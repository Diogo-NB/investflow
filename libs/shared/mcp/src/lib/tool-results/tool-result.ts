import type { CallToolResult } from '@modelcontextprotocol/server';
import { ApiError } from '../api-client/api.error';

// A thrown error's message would reach the model as is, internal addresses
// included, so only the API's own explanations pass through.
export async function toolResult(
  read: () => Promise<unknown>,
): Promise<CallToolResult> {
  try {
    return toContent(await read());
  } catch (error: unknown) {
    if (error instanceof ApiError && error.code && error.status < 500) {
      return {
        ...toContent({
          code: error.code,
          message: error.userMessage,
          details: error.details,
        }),
        isError: true,
      };
    }
    console.error('MCP tool failed:', error);
    return {
      ...toContent({
        code: 'INVESTFLOW_UNAVAILABLE',
        message:
          'InvestFlow could not answer. Try again later; if it persists, reconnect InvestFlow.',
      }),
      isError: true,
    };
  }
}

function toContent(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}
