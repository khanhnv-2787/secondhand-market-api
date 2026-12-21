import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { ApiEnvelopeResponse } from '../common/api-envelope-response.decorator';
import { TransformInterceptor } from '../common/transform.interceptor';
import { CategoriesService } from './categories.service';
import { CategoryResponseDto } from './category-response.dto';

@ApiTags('categories')
@Public()
@UseInterceptors(TransformInterceptor)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sach danh muc' })
  @ApiEnvelopeResponse(CategoryResponseDto, { isArray: true })
  async findAll(): Promise<CategoryResponseDto[]> {
    const categories = await this.categoriesService.findAll();
    return categories.map((category) =>
      CategoryResponseDto.fromEntity(category),
    );
  }
}
