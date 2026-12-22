import { z } from 'zod';

export interface ToolRequestClass<Shape extends z.core.$ZodLooseShape> {
  new (): z.output<z.ZodObject<Shape>>;
  readonly schema: z.ZodObject<Shape>;
}

/**
 * The base of a tool's request class, as class-validator's decorators are for
 * an HTTP one: `class OfferIdRequest extends ToolRequest({ offerId: z.uuid() })`.
 * `@InvestFlowTool()` finds the schema through the method's parameter type.
 */
export function ToolRequest<Shape extends z.core.$ZodLooseShape>(
  shape: Shape,
): ToolRequestClass<Shape> {
  return class {
    static readonly schema = z.object(shape);
  } as unknown as ToolRequestClass<Shape>;
}
