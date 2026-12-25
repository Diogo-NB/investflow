import 'reflect-metadata';
import type { ToolAnnotations } from '@modelcontextprotocol/server';
import { applyDecorators, UseFilters, UseInterceptors } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { ToolCallInterceptor } from './tool-call.interceptor';
import { ToolErrorFilter } from './tool-error.filter';

// read changes nothing, create only adds, and change replaces or deletes what
// the user has.
export type ToolEffect = 'read' | 'create' | 'change';

const ANNOTATIONS: Readonly<Record<ToolEffect, ToolAnnotations>> = {
  read: { readOnlyHint: true, openWorldHint: false },
  create: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  change: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
};

interface InvestFlowToolOptions<Output extends z.ZodObject> {
  readonly name: string;
  // Shown to the user, in pt-BR.
  readonly title: string;
  // The assistant's documentation, in English.
  readonly description: string;
  readonly effect: ToolEffect;
  readonly output: Output;
}

/**
 * Exposes a method as a tool, as `@Get()` exposes one as an endpoint. Its
 * input is the method's parameter, a `ToolRequest` class. Every tool gets its
 * errors answered safely and its calls logged, and one that does not return
 * `output` fails to compile.
 */
export function InvestFlowTool<Output extends z.ZodObject>({
  effect,
  output,
  ...description
}: InvestFlowToolOptions<Output>) {
  return <Method extends (request: never) => Promise<z.input<Output>>>(
    target: object,
    methodName: string | symbol,
    descriptor: TypedPropertyDescriptor<Method>,
  ): void => {
    applyDecorators(
      Tool({
        ...description,
        inputSchema: requestSchemaOf(target, methodName),
        outputSchema: output,
        annotations: ANNOTATIONS[effect],
      }),
      UseInterceptors(ToolCallInterceptor),
      UseFilters(ToolErrorFilter),
    )(target, methodName, descriptor);
  };
}

function requestSchemaOf(
  target: object,
  methodName: string | symbol,
): z.ZodObject {
  const [request]: { schema?: unknown }[] =
    Reflect.getMetadata('design:paramtypes', target, methodName) ?? [];
  if (!request) return z.strictObject({});
  if (request.schema instanceof z.ZodObject) return request.schema;
  throw new TypeError(
    `${target.constructor.name}.${String(methodName)} must take a ToolRequest class, ` +
      'imported as a value and not with `import type`',
  );
}
