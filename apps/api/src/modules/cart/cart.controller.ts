import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { addCartItemSchema, uuidSchema, z } from '@buildmate/validation';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CartService } from './cart.service.js';

@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.cartService.getGroupedCart(user.id);
  }

  @Post('items')
  addItem(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(addCartItemSchema)) body: z.infer<typeof addCartItemSchema>,
  ) {
    return this.cartService.addItem(user.id, body.sellerOfferId, body.qtySellingUnit);
  }

  @Delete('items/:id')
  removeItem(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.cartService.removeItem(user.id, id);
  }
}
