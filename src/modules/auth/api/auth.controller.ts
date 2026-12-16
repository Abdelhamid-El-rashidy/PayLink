import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/api/public.decorator';
import { AuthService } from '../application/auth.service';
import { LoginRequestDto, RegisterRequestDto } from './auth.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new customer account (creates wallet)' })
  async register(@Body() dto: RegisterRequestDto) {
    return this.auth.registerCustomer(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and receive a JWT access token' })
  async login(@Body() dto: LoginRequestDto) {
    return this.auth.login(dto);
  }
}
