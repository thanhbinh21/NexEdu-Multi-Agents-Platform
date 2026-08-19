import { Module } from '@nestjs/common';
import { SePayController } from './sepay.controller.js';

@Module({ controllers: [SePayController] })
export class SePayModule {}
