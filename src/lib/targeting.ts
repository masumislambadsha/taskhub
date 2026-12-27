import type { DeviceType } from "@/lib/device-type";

/**
 * The conditions of tasks that a worker could really submit to: not above their level, and made for the device in their
 * hands. The task list, the search and the recommendations share them, and the submission route checks both again.
 * A task without the field (or with an empty device list) is for everybody. Without a device only the level counts.
 */
export function doableTasks(level: number, device?: DeviceType): Array<Record<string, unknown>> {
  return [
    ...(device ? [{ $or: [{ devices: { $exists: false } }, { devices: { $size: 0 } }, { devices: device }] }] : []),
    { $or: [{ minLevel: { $exists: false } }, { minLevel: { $lte: level } }] },
  ];
}
