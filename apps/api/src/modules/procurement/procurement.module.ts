import { Module } from '@nestjs/common';
import { ProcurementController } from './procurement.controller.js';

@Module({
  controllers: [ProcurementController],
})
export class ProcurementModule {}
