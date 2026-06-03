import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Request, Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = { code: "INTERNAL_ERROR", message: "Internal server error" };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      body = typeof res === "string" ? { code: "ERROR", message: res } : (res as Record<string, unknown>);
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === "P2002") { status = HttpStatus.CONFLICT; body = { code: "UNIQUE_CONSTRAINT", message: "Resource already exists" }; }
      else if (exception.code === "P2025") { status = HttpStatus.NOT_FOUND; body = { code: "NOT_FOUND", message: "Resource not found" }; }
    }

    if (status >= 500) this.logger.error(`${request.method} ${request.url}`, exception instanceof Error ? exception.stack : exception);
    response.status(status).json(body);
  }
}
