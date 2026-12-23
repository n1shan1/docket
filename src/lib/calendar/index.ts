import "server-only";
import { simulator } from "./simulator";
import type { Calendar } from "./types";

/** The simulator is the only calendar so far. Cal.com would be the second version, and needs an account. */
export const calendar = (): Calendar => simulator;
