import { Controller, Get } from '@nestjs/common';

const PORT = parseInt(process.env.PORT || '3007', 10);

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
  health() {
    return { status: 'ok', service: 'community-service', port: PORT };
  }
}
