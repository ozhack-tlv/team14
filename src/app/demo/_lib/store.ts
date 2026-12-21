"use client";
// Import the demo database from HERE (not from ./db): this module makes sure a fresh demo world can be built.
import { setSeed } from "./db";
import { seedDB } from "./seed";

setSeed(seedDB);

export { getDB, mutate, resetDemo, useDB, nextId, nowISO } from "./db";
export type * from "./db";
