import { Global, Module } from '@nestjs/common';
import { InternalApiService } from './internal-api.service';

@Global()
@Module({
  providers: [InternalApiService],
  exports: [InternalApiService],
})
export class InternalApiModule {}
