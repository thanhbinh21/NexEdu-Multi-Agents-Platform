import { Controller, Get } from '@nestjs/common';

const PORT = parseInt(process.env.PORT || '3006', 10);

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
  health() {
    return { status: 'ok', service: 'learning-service', port: PORT };
  }
}
