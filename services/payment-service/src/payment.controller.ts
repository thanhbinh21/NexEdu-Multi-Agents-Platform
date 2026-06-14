import { Controller, Get, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import {
  continuePayment as continuePaymentHandler,
  createOrder as createOrderHandler,
  getAdminOrders as getAdminOrdersHandler,
  getAdminRevenueAnalytics as getAdminRevenueAnalyticsHandler,
  getMyOrders as getMyOrdersHandler,
  getOrder as getOrderHandler,
  getRevenueAnalytics as getRevenueAnalyticsHandler,
} from './controllers/order.controller.js';
import { handleVNPayIPN, handleVNPayReturn } from './controllers/vnpay.controller.js';
import { getOrderEventHistory } from './controllers/event-history.controller.js';
import {
  getInstructorEarnings,
  getInstructorEarningsSummary,
  getInstructorPayoutProfile,
  upsertInstructorPayoutProfile,
} from './controllers/earnings.controller.js';
import {
  createPayout,
  listMyPayouts,
  listPayouts,
  updatePayout,
} from './controllers/payout.controller.js';
import { AdminGuard, AuthGuard, InstructorGuard } from './common/guards/request.guards.js';

@Controller()
export class PaymentController {
  @Get(['health', 'livez', 'readyz'])
  health(@Res() res: Response): Response {
    const response: ApiResponse<{ service: string }> = {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'payment-service' },
      trace_id: '',
    };
    return res.status(200).json(response);
  }

  @Get('api/vnpay-return')
  handleVNPayReturn(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return handleVNPayReturn(req, res);
  }

  @Get('api/vnpay-ipn')
  handleVNPayIPNGet(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return handleVNPayIPN(req, res);
  }

  @Post('api/vnpay-ipn')
  handleVNPayIPNPost(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return handleVNPayIPN(req, res);
  }

  @Post('api/orders/analytics/revenue')
  @UseGuards(AuthGuard)
  getRevenueAnalytics(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getRevenueAnalyticsHandler(req, res);
  }

  @Post('api/orders')
  @UseGuards(AuthGuard)
  createOrder(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return createOrderHandler(req, res);
  }

  @Post('api/orders/:id/continue')
  @UseGuards(AuthGuard)
  continuePayment(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return continuePaymentHandler(req, res);
  }

  @Get('api/orders/my')
  @UseGuards(AuthGuard)
  getMyOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getMyOrdersHandler(req, res);
  }

  @Get('api/orders/:id')
  @UseGuards(AuthGuard)
  getOrder(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getOrderHandler(req, res);
  }

  @Get('api/admin/revenue-analytics')
  @UseGuards(AdminGuard)
  getAdminRevenueAnalytics(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getAdminRevenueAnalyticsHandler(req, res);
  }

  @Get('api/admin/orders')
  @UseGuards(AdminGuard)
  getAdminOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getAdminOrdersHandler(req, res);
  }

  @Get('api/admin/orders/:orderId/events')
  @UseGuards(AdminGuard)
  getOrderEventHistory(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return getOrderEventHistory(req, res);
  }

  @Get('api/instructor/earnings/summary')
  @UseGuards(AuthGuard, InstructorGuard)
  getInstructorEarningsSummary(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getInstructorEarningsSummary(req, res);
  }

  @Get('api/instructor/earnings')
  @UseGuards(AuthGuard, InstructorGuard)
  getInstructorEarnings(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getInstructorEarnings(req, res);
  }

  @Get('api/instructor/payout-profile')
  @UseGuards(AuthGuard, InstructorGuard)
  getInstructorPayoutProfile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return getInstructorPayoutProfile(req, res);
  }

  @Put('api/instructor/payout-profile')
  @UseGuards(AuthGuard, InstructorGuard)
  upsertInstructorPayoutProfile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return upsertInstructorPayoutProfile(req, res);
  }

  @Get('api/instructor/payouts/my')
  @UseGuards(AuthGuard, InstructorGuard)
  listMyPayouts(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return listMyPayouts(req, res);
  }

  @Post('api/instructor/payouts')
  @UseGuards(AuthGuard, InstructorGuard)
  createPayout(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return createPayout(req, res);
  }

  @Get('api/admin/payouts')
  @UseGuards(AdminGuard)
  listPayouts(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return listPayouts(req, res);
  }

  @Patch('api/admin/payouts/:id')
  @UseGuards(AdminGuard)
  updatePayout(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return updatePayout(req, res);
  }
}
