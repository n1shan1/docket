import "server-only";
import { simulator } from "./simulator";
import type { Messenger } from "./types";

/** The simulator is the only sender so far. A real one needs an account, and a webhook for replies so that STOP works. */
export const messenger = (): Messenger => simulator;
