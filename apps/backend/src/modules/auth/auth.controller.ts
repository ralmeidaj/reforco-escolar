import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  Res,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { SendInviteDto } from './dto/send-invite.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateUserDirectDto } from './dto/create-user-direct.dto';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto';
import { AdminSetPasswordDto } from './dto/admin-set-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Cadastro de usuário no tenant' })
  @ApiResponse({ status: 201, description: 'Usuário criado com sucesso' })
  @ApiResponse({ status: 409, description: 'E-mail já cadastrado' })
  async signup(@Req() req: any, @Res({ passthrough: true }) res: any, @Body() dto: SignupDto) {
    const tenantId = req.tenant?.id;
    const result = await this.authService.signup(tenantId, dto);
    this.setAccessCookie(res, result.accessToken);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Login de usuário' })
  @ApiResponse({ status: 200, description: 'Login bem-sucedido' })
  @ApiResponse({ status: 401, description: 'Credenciais inválidas' })
  async login(@Req() req: any, @Res({ passthrough: true }) res: any, @Body() dto: LoginDto) {
    const tenantId = req.tenant?.id;
    const result = await this.authService.login(tenantId, dto);
    this.setAccessCookie(res, result.accessToken);
    return result;
  }

  @Public()
  @Post('login/mobile')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Login mobile — sem slug, retorna tenantSlug no body' })
  @ApiResponse({ status: 200, description: 'Login bem-sucedido ou seleção de escola necessária' })
  @ApiResponse({ status: 401, description: 'Credenciais inválidas' })
  async loginMobile(@Res({ passthrough: true }) res: any, @Body() dto: LoginDto) {
    const result = await this.authService.loginMobile(dto);
    // Web usa esta rota pra resolver o tenant sem slug; o cookie é o que autentica
    // chamadas diretas à API (mobile ignora — usa Authorization: Bearer)
    if ('accessToken' in result) {
      this.setAccessCookie(res, result.accessToken);
    }
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar access token (web — cookie)' })
  @ApiResponse({ status: 200, description: 'Token renovado' })
  @ApiBody({ schema: { properties: { refreshToken: { type: 'string' } } } })
  async refresh(
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Body('refreshToken') refreshToken: string,
  ) {
    const userId = req.user?.sub ?? req.body?.userId;
    const result = await this.authService.refresh(userId, refreshToken);
    this.setAccessCookie(res, result.accessToken);
    return result;
  }

  @Public()
  @Post('refresh/mobile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar access token (mobile — body)' })
  @ApiResponse({ status: 200, description: 'Token renovado' })
  @ApiBody({
    schema: { properties: { userId: { type: 'string' }, refreshToken: { type: 'string' } } },
  })
  async refreshMobile(
    @Body('userId') userId: string,
    @Body('refreshToken') refreshToken: string,
  ) {
    return this.authService.refresh(userId, refreshToken);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar link de recuperação de senha' })
  @ApiResponse({ status: 204, description: 'E-mail enviado se o endereço estiver cadastrado' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  @ApiOperation({ summary: 'Redefinir senha com token' })
  @ApiResponse({ status: 204, description: 'Senha redefinida com sucesso' })
  @ApiResponse({ status: 400, description: 'Token inválido ou expirado' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Perfil do usuário autenticado' })
  @ApiResponse({ status: 200, description: 'Dados do usuário' })
  async me(@Req() req: any) {
    return this.authService.getProfile(req.user.sub);
  }

  @ApiBearerAuth()
  @Patch('profile')
  @ApiOperation({ summary: 'Atualizar perfil do usuário autenticado' })
  @ApiResponse({ status: 200, description: 'Perfil atualizado' })
  @ApiResponse({ status: 400, description: 'Senha atual incorreta' })
  @ApiResponse({ status: 409, description: 'E-mail já está em uso' })
  async updateProfile(@Req() req: any, @Body() body: { name?: string; email?: string; currentPassword?: string; newPassword?: string }) {
    return this.authService.updateProfile(req.user.sub, body);
  }

  @ApiBearerAuth()
  @Roles('tenant_admin')
  @Post('invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Convidar usuário por e-mail' })
  @ApiResponse({ status: 204, description: 'Convite enviado' })
  @ApiResponse({ status: 409, description: 'Usuário já cadastrado' })
  async sendInvite(@Req() req: any, @Body() dto: SendInviteDto) {
    await this.authService.sendInvite(req.tenant.id, req.tenant.slug, req.user.sub, dto);
  }

  @Public()
  @Post('invite/accept')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Aceitar convite e criar conta' })
  @ApiResponse({ status: 201, description: 'Conta criada' })
  @ApiResponse({ status: 400, description: 'Convite inválido ou expirado' })
  async acceptInvite(@Res({ passthrough: true }) res: any, @Body() dto: AcceptInviteDto) {
    const result = await this.authService.acceptInvite(dto);
    this.setAccessCookie(res, result.accessToken);
    return result;
  }

  @ApiBearerAuth()
  @Roles('tenant_admin')
  @Post('users')
  @ApiOperation({ summary: 'Cadastrar usuário diretamente (sem convite)' })
  @ApiResponse({ status: 201, description: 'Usuário criado' })
  @ApiResponse({ status: 409, description: 'E-mail já cadastrado' })
  createUserDirect(@Req() req: any, @Body() dto: CreateUserDirectDto) {
    return this.authService.createUserDirect(req.tenant.id, dto);
  }

  @ApiBearerAuth()
  @Roles('tenant_admin')
  @Patch('users/:id')
  @ApiOperation({ summary: 'Editar perfil de um usuário do tenant (admin)' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 200, description: 'Usuário atualizado' })
  updateUserProfile(@Req() req: any, @Param('id') id: string, @Body() dto: UpdateUserProfileDto) {
    return this.authService.updateUserProfile(req.tenant.id, id, dto);
  }

  @ApiBearerAuth()
  @Roles('tenant_admin')
  @Patch('users/:id/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Redefinir a senha de um usuário do tenant (admin, sem exigir a senha atual)' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 204, description: 'Senha redefinida' })
  async adminSetPassword(@Req() req: any, @Param('id') id: string, @Body() dto: AdminSetPasswordDto) {
    await this.authService.adminSetPassword(req.tenant.id, id, dto.newPassword);
  }

  @ApiBearerAuth()
  @Roles('tenant_admin', 'teacher')
  @Get('users')
  @ApiOperation({ summary: 'Listar usuários do tenant por role' })
  @ApiQuery({ name: 'role', required: false, enum: ['teacher', 'student', 'guardian', 'tenant_admin'] })
  @ApiResponse({ status: 200 })
  listUsers(@Req() req: any, @Query('role') role?: string) {
    return this.authService.listUsers(req.tenant.id, role);
  }

  @ApiBearerAuth()
  @Roles('tenant_admin')
  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Excluir usuário do tenant (soft delete)' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 204, description: 'Usuário excluído' })
  @ApiResponse({ status: 400, description: 'Tentativa de excluir a própria conta' })
  @ApiResponse({ status: 401, description: 'Usuário não encontrado' })
  async deleteUser(@Req() req: any, @Param('id') id: string) {
    await this.authService.deleteUser(req.tenant.id, id, req.user.sub);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Logout — revoga todos os refresh tokens' })
  @ApiResponse({ status: 204 })
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    await this.authService.logout(req.user.sub);
    res.clearCookie('access_token');
  }

  private setAccessCookie(res: any, token: string) {
    res.cookie('access_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 20 * 60 * 1000,
    });
  }
}
