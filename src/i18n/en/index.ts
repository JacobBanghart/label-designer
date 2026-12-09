/**
 * The English source catalog: every message the app shows, by id. Split by
 * area so each file stays readable; ids are prefixed with their area, and the
 * catalog test fails if two areas define the same id. A comment above an id
 * is context for translators.
 */

import { app } from "./app.ts";
import { canvas } from "./canvas.ts";
import { common } from "./common.ts";
import { data } from "./data.ts";
import { inspector } from "./inspector.ts";
import { library } from "./library.ts";
import { print } from "./print.ts";

export const enAreas = { common, app, canvas, inspector, print, library, data } as const;

export const en = { ...common, ...app, ...canvas, ...inspector, ...print, ...library, ...data };

export type MessageId = keyof typeof en;
