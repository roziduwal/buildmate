import { Module } from '@nestjs/common';
import { SmartToolsController, TrustController } from './platform-extensions.controller.js';

@Module({
  controllers: [TrustController, SmartToolsController],
})
export class PlatformExtensionsModule {}
