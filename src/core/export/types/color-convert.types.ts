export interface Conversion {
  m: readonly (readonly number[])[]
  encode: (linear: number) => number
}
