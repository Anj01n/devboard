import type { Request } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';

/** A request whose body `validateBody(schema)` has already validated into `Body`. */
export type TypedRequest<Body> = Request<ParamsDictionary, unknown, Body>;
