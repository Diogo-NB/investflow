import { Global, Module } from '@nestjs/common';
import { CurrentToolCall } from './current-tool-call';
import { PendingWorkWaiter } from './pending-work-waiter';

// Global because the interceptor @InvestFlowTool() adds is resolved in the
// module of each tool.
@Global()
@Module({
  providers: [CurrentToolCall, PendingWorkWaiter],
  exports: [CurrentToolCall, PendingWorkWaiter],
})
export class ToolCallsModule {}
