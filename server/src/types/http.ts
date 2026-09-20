import type { Request } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';

/**
 * An Express request whose JSON body has already been validated into `Body`.
 *
 * The annotation is a claim that `validateBody(schema)` makes true at runtime —
 * see the route definitions. Keeping `ParamsDictionary` as the params type
 * matters: narrowing it to `unknown` would make the request incompatible with
 * every helper that takes a plain `Request`.
 */
export type TypedRequest<Body> = Request<ParamsDictionary, unknown, Body>;
