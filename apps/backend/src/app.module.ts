import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TenantInterceptor } from './common/interceptors/tenant.interceptor';
import { RedisModule } from './common/redis/redis.module';
import { TenantSecretsCipherModule } from './common/crypto/tenant-secrets-cipher.module';
import { OpenAiModule } from './common/openai/openai.module';
import { GoogleCalendarModule } from './common/google-calendar/google-calendar.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { TenantGuard } from './common/guards/tenant.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { SnakeNamingStrategy } from './database/snake-naming.strategy';
import { SubjectsModule } from './modules/subjects/subjects.module';
import { GroupsModule } from './modules/groups/groups.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { ProgressModule } from './modules/progress/progress.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { CommunicationModule } from './modules/communication/communication.module';
import { FinanceModule } from './modules/finance/finance.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { AiModule } from './modules/ai/ai.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { PartnerTeachersModule } from './modules/partner-teachers/partner-teachers.module';
import { GuardianRequestsModule } from './modules/guardian-requests/guardian-requests.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env',
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
        autoLoadEntities: true,
        synchronize: false,
        migrationsRun: true,
        namingStrategy: new SnakeNamingStrategy(),
      }),
    }),

    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 10 },
      { name: 'medium', ttl: 60000, limit: 100 },
    ]),

    ScheduleModule.forRoot(),

    RedisModule,
    TenantSecretsCipherModule,
    OpenAiModule,
    GoogleCalendarModule,
    TenantsModule,
    AuthModule,
    SubjectsModule,
    GroupsModule,
    RoomsModule,
    SchedulingModule,
    AttendanceModule,
    ProgressModule,
    TasksModule,
    CommunicationModule,
    FinanceModule,
    ReportsModule,
    SuperAdminModule,
    AiModule,
    OnboardingModule,
    PartnerTeachersModule,
    GuardianRequestsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
  ],
})
export class AppModule {}
