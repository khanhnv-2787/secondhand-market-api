import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrderTransitionsService } from './order-transitions.service';
import { OrdersService } from './orders.service';

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, OrderTransitionsService],
})
export class OrdersModule {}
