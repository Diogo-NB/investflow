import type { CallToolResult } from '@modelcontextprotocol/server';
import { Catch, type ExceptionFilter } from '@nestjs/common';
import { ApiError } from '../api-client/api.error';

// ToolCallInterceptor has logged the error; this decides what the assistant
// is told about it.
@Catch()
export class ToolErrorFilter implements ExceptionFilter {
  catch(error: unknown): CallToolResult {
    const answer =
      error instanceof ApiError && error.isExpected
        ? {
            code: error.code,
            message: error.userMessage,
            details: error.details,
          }
        : {
            // The error's own message may hold internal addresses.
            code: 'INVESTFLOW_UNAVAILABLE',
            message:
              'InvestFlow could not answer. A change you asked for may still have been ' +
              'saved: check before repeating it. If this persists, reconnect InvestFlow.',
          };
    return {
      content: [{ type: 'text', text: JSON.stringify(answer) }],
      isError: true,
    };
  }
}
