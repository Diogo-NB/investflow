import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { McpExecutionContext } from '@nestjs/mcp';
import { Observable, tap } from 'rxjs';
import { ApiError } from '../api-client/api.error';
import { CurrentToolCall } from './current-tool-call';

// Logs the outcome of a call, never its input, which is the user's data.
@Injectable()
export class ToolCallInterceptor implements NestInterceptor {
  private readonly logger = new Logger('ToolCall');

  constructor(private readonly currentCall: CurrentToolCall) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const call = McpExecutionContext.create(context).getContext();
    const startedAt = performance.now();
    const duration = () => `${Math.round(performance.now() - startedAt)} ms`;
    return new Observable((subscriber) =>
      this.currentCall.run(call, () =>
        next
          .handle()
          .pipe(
            tap({
              next: () =>
                this.logger.log(`${call.name} answered in ${duration()}`),
              error: (error: unknown) =>
                this.logFailure(call.name, duration(), error),
            }),
          )
          .subscribe(subscriber),
      ),
    );
  }

  private logFailure(tool: string, duration: string, error: unknown): void {
    if (error instanceof ApiError && error.isExpected) {
      this.logger.log(`${tool} rejected in ${duration}: ${error.code}`);
      return;
    }
    const cause = error instanceof Error && error.cause;
    this.logger.error(
      `${tool} failed in ${duration}: ${error}${cause ? ` (${cause})` : ''}`,
      error instanceof Error ? error.stack : undefined,
    );
  }
}
