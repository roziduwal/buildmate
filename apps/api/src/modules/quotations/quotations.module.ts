import { Module } from '@nestjs/common';
import { QuotationsController } from './quotations.controller.js';

@Module({
  controllers: [QuotationsController],
})
export class QuotationsModule {}
