// The slice of madge's API that check-cycles uses (the package ships no types).
declare module "madge" {
  interface MadgeInstance {
    circular(): string[][]
  }
  export default function madge(path: string, config?: Record<string, unknown>): Promise<MadgeInstance>
}
