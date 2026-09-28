/*
 * LUMEN streaming JPEG encoder: a thin scanline wrapper over libjpeg-turbo (ADR-0026).
 * One encoder at a time. Compressed bytes accumulate in a growable buffer that the JS side drains after every call
 * (enc_out_ptr / enc_out_len / enc_out_reset), so memory stays at roughly one MCU row of output.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <setjmp.h>
#include "jpeglib.h"
#include "jerror.h"
#include <emscripten/emscripten.h>

struct err_mgr {
  struct jpeg_error_mgr pub;
  jmp_buf jump;
};

static struct jpeg_compress_struct cinfo;
static struct err_mgr jerr;
static struct jpeg_destination_mgr dest;
static unsigned char *out_buf = NULL;
static size_t out_cap = 0;
static size_t out_len = 0;
static int active = 0;

static void on_error(j_common_ptr c) {
  struct err_mgr *e = (struct err_mgr *)c->err;
  longjmp(e->jump, 1);
}

static void on_message(j_common_ptr c) { (void)c; }

static void dest_init(j_compress_ptr c) {
  c->dest->next_output_byte = out_buf + out_len;
  c->dest->free_in_buffer = out_cap - out_len;
}

/* Buffer full: grow it (the JS side drains and resets it between calls, so it stays small). */
static boolean dest_empty(j_compress_ptr c) {
  size_t used = out_cap;
  size_t cap = out_cap * 2;
  unsigned char *grown = (unsigned char *)realloc(out_buf, cap);
  if (!grown) ERREXIT(c, JERR_OUT_OF_MEMORY);
  out_buf = grown;
  out_cap = cap;
  out_len = used;
  c->dest->next_output_byte = out_buf + used;
  c->dest->free_in_buffer = cap - used;
  return TRUE;
}

static void dest_term(j_compress_ptr c) { out_len = out_cap - c->dest->free_in_buffer; }

static void sync_len(void) {
  if (active) out_len = out_cap - dest.free_in_buffer;
}

EMSCRIPTEN_KEEPALIVE unsigned char *enc_alloc(int n) { return (unsigned char *)malloc((size_t)n); }
EMSCRIPTEN_KEEPALIVE void enc_free(unsigned char *p) { free(p); }

/* Starts an encode of RGBA rows (alpha ignored). subsamp: 0 = 4:2:0, 1 = 4:4:4. ppi 0 = no density. */
EMSCRIPTEN_KEEPALIVE int enc_begin(int width, int height, int quality, int subsamp, int ppi) {
  if (active) jpeg_destroy_compress(&cinfo);
  active = 0;
  if (!out_buf) {
    out_cap = 1 << 16;
    out_buf = (unsigned char *)malloc(out_cap);
    if (!out_buf) return -1;
  }
  out_len = 0;
  cinfo.err = jpeg_std_error(&jerr.pub);
  jerr.pub.error_exit = on_error;
  jerr.pub.output_message = on_message;
  if (setjmp(jerr.jump)) {
    jpeg_destroy_compress(&cinfo);
    return -2;
  }
  jpeg_create_compress(&cinfo);
  dest.init_destination = dest_init;
  dest.empty_output_buffer = dest_empty;
  dest.term_destination = dest_term;
  cinfo.dest = &dest;
  cinfo.image_width = (JDIMENSION)width;
  cinfo.image_height = (JDIMENSION)height;
  cinfo.input_components = 4;
  cinfo.in_color_space = JCS_EXT_RGBX;
  jpeg_set_defaults(&cinfo);
  jpeg_set_quality(&cinfo, quality, TRUE);
  int h = subsamp == 1 ? 1 : 2;
  cinfo.comp_info[0].h_samp_factor = h;
  cinfo.comp_info[0].v_samp_factor = h;
  if (ppi > 0) {
    cinfo.density_unit = 1;
    cinfo.X_density = (UINT16)ppi;
    cinfo.Y_density = (UINT16)ppi;
  }
  jpeg_start_compress(&cinfo, TRUE);
  active = 1;
  sync_len();
  return 0;
}

/* Writes an APPn marker (e.g. 0xE1 Exif) right after the SOI/JFIF header, before any scanline. */
EMSCRIPTEN_KEEPALIVE int enc_marker(int marker, const unsigned char *data, int len) {
  if (!active) return -1;
  if (setjmp(jerr.jump)) return -2;
  jpeg_write_marker(&cinfo, marker, data, (unsigned int)len);
  sync_len();
  return 0;
}

/* Embeds an ICC profile as APP2 ICC_PROFILE chunks (split per the ICC spec when over 64 KB). */
EMSCRIPTEN_KEEPALIVE int enc_icc(const unsigned char *data, int len) {
  if (!active) return -1;
  if (setjmp(jerr.jump)) return -2;
  jpeg_write_icc_profile(&cinfo, data, (unsigned int)len);
  sync_len();
  return 0;
}

/* Compresses `rows` RGBA rows (width * 4 bytes each). Returns rows consumed, or -2 on error. */
EMSCRIPTEN_KEEPALIVE int enc_rows(unsigned char *rgba, int rows) {
  if (!active) return -1;
  if (setjmp(jerr.jump)) return -2;
  int done = 0;
  size_t stride = (size_t)cinfo.image_width * 4;
  while (done < rows) {
    JSAMPROW row = rgba + (size_t)done * stride;
    done += (int)jpeg_write_scanlines(&cinfo, &row, 1);
  }
  sync_len();
  return done;
}

EMSCRIPTEN_KEEPALIVE int enc_finish(void) {
  if (!active) return -1;
  if (setjmp(jerr.jump)) return -2;
  jpeg_finish_compress(&cinfo);
  out_len = out_cap - dest.free_in_buffer;
  jpeg_destroy_compress(&cinfo);
  active = 0;
  return 0;
}

EMSCRIPTEN_KEEPALIVE void enc_abort(void) {
  if (active) jpeg_destroy_compress(&cinfo);
  active = 0;
  out_len = 0;
}

EMSCRIPTEN_KEEPALIVE unsigned char *enc_out_ptr(void) { return out_buf; }
EMSCRIPTEN_KEEPALIVE int enc_out_len(void) { return (int)out_len; }

/* Called by JS after copying the pending bytes out: the next bytes start at the buffer's head again. */
EMSCRIPTEN_KEEPALIVE void enc_out_reset(void) {
  out_len = 0;
  if (active) {
    dest.next_output_byte = out_buf;
    dest.free_in_buffer = out_cap;
  }
}

/* ---- Streaming decode (export source cache): scanlines out, one strip at a time ---------------------------------- */

static struct jpeg_decompress_struct dinfo;
static struct err_mgr derr;
static int dactive = 0;
static int dicc = 0;

/*
 * Opens a JPEG held in the heap and reads its header. Returns 0 when it can be streamed as RGBA, 1 when the caller
 * must use the browser instead (progressive: libjpeg would buffer every coefficient of the image; CMYK), <0 on error.
 */
EMSCRIPTEN_KEEPALIVE int dec_begin(const unsigned char *data, int len) {
  if (dactive) jpeg_destroy_decompress(&dinfo);
  dactive = 0;
  dicc = 0;
  dinfo.err = jpeg_std_error(&derr.pub);
  derr.pub.error_exit = on_error;
  derr.pub.output_message = on_message;
  if (setjmp(derr.jump)) {
    jpeg_destroy_decompress(&dinfo);
    return -2;
  }
  jpeg_create_decompress(&dinfo);
  dactive = 1;
  jpeg_mem_src(&dinfo, data, (unsigned long)len);
  jpeg_save_markers(&dinfo, JPEG_APP0 + 2, 0xFFFF);
  jpeg_read_header(&dinfo, TRUE);
  JOCTET *icc = NULL;
  unsigned int icc_len = 0;
  if (jpeg_read_icc_profile(&dinfo, &icc, &icc_len)) {
    dicc = (int)icc_len;
    free(icc);
  }
  if (dinfo.progressive_mode || dinfo.jpeg_color_space == JCS_CMYK || dinfo.jpeg_color_space == JCS_YCCK) return 1;
  dinfo.out_color_space = JCS_EXT_RGBX;
  jpeg_start_decompress(&dinfo);
  return 0;
}

EMSCRIPTEN_KEEPALIVE int dec_width(void) { return dactive ? (int)dinfo.output_width : 0; }
EMSCRIPTEN_KEEPALIVE int dec_height(void) { return dactive ? (int)dinfo.output_height : 0; }
/* Size of an embedded ICC profile (0 = none): only untagged or sRGB-tagged files are streamed. */
EMSCRIPTEN_KEEPALIVE int dec_icc_size(void) { return dicc; }

/* Decodes up to `rows` RGBA rows into `out`. Returns rows decoded, or -2 on error. */
EMSCRIPTEN_KEEPALIVE int dec_rows(unsigned char *out, int rows) {
  if (!dactive) return -1;
  if (setjmp(derr.jump)) return -2;
  int done = 0;
  size_t stride = (size_t)dinfo.output_width * 4;
  while (done < rows && dinfo.output_scanline < dinfo.output_height) {
    JSAMPROW row = out + (size_t)done * stride;
    done += (int)jpeg_read_scanlines(&dinfo, &row, 1);
  }
  return done;
}

EMSCRIPTEN_KEEPALIVE void dec_end(void) {
  if (dactive) jpeg_destroy_decompress(&dinfo);
  dactive = 0;
}
