import { LoanService, ToolService } from '@services';
import { LoanController } from './controllers/loan-controller';
import { ToolController } from './controllers/tool-controller';
import { FileToolRepository } from './repositories/file-tool-repository';
import { LoanRepository } from './repositories/loan-repository';
import { MemoryToolRepository } from './repositories/memory-tool-repository';
import type { ToolRepository } from './repositories/tool-repository';

const tools: ToolRepository = process.env.TOOLS_FILE
  ? new FileToolRepository(process.env.TOOLS_FILE)
  : new MemoryToolRepository();

const toolService = new ToolService(tools);
const loanService = new LoanService(new LoanRepository(), toolService);

export const toolController = new ToolController(toolService);
export const loanController = new LoanController(loanService);
