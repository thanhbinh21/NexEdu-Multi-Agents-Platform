import { Module } from '@nestjs/common';
import { VNPayController } from './vnpay.controller.js';

@Module({
  controllers: [VNPayController],
})
export class VNPayModule {}
