/** The parts of the Battery API the low-battery hint reads. */
export type BatteryManager = EventTarget & { level: number; charging: boolean }
