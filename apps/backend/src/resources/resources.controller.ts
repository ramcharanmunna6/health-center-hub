import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ResourcesService } from './resources.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';

@ApiTags('Hospital Resources')
@Controller('v1/resources')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Post()
  @ApiOperation({ summary: 'Create hospital resource (Beds, Rooms, Equipment)' })
  async create(@Request() req: any, @Body() dto: CreateResourceDto) {
    return this.resourcesService.create(req.user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get hospital resources' })
  async findAll(
    @Request() req: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.resourcesService.findAllForHospital(req.user, type, status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get resource details' })
  async findOne(@Request() req: any, @Param('id') id: string) {
    return this.resourcesService.findOne(req.user, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update resource availability or status' })
  async update(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateResourceDto) {
    return this.resourcesService.update(req.user, id, dto);
  }
}
