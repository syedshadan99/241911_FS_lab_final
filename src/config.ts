import { hostname } from "node:os";
export const node = process.env.INSTANCE_ID || hostname();
export const release = process.env.RELEASE_ID || "local";
