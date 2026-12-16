import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { CategoriesService } from './categories.service';
import { CategoryResponseDto } from './category-response.dto';

@ApiTags('categories')
@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sach danh muc' })
  @ApiOkResponse({ type: CategoryResponseDto, isArray: true })
  async findAll(): Promise<CategoryResponseDto[]> {
    const categories = await this.categoriesService.findAll();
    return categories.map((category) =>
      CategoryResponseDto.fromEntity(category),
    );
  }
}
