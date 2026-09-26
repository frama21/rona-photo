export const DETECTOR_MODEL = "picodet-s"

export const SEGMENTER_MODEL = "u2netp"

export const DETECTOR_INPUT_SIZE = 320

export const SEGMENTER_INPUT_SIZE = 320

export const PERSON_CLASS_ID = 0

export const DETECTOR_CONF_THRESHOLD = 0.5

// PicoDet-S's own preprocessing convention: plain resize (no letterbox) +
// ImageNet mean/std in 0-255 space, RGB order.
export const DETECTOR_MEAN = [123.675, 116.28, 103.53]

export const DETECTOR_STD = [58.395, 57.12, 57.375]

// Widen a detected box before segmenting it: a tight person bbox often clips
// outstretched hands, hair or feet that U²-Net would otherwise pick up fine.
export const BBOX_PADDING_RATIO = 0.15
