"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateMobileApi = generateMobileApi;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const SCALAR_TYPES = new Set([
    "BigInt",
    "Boolean",
    "Bytes",
    "DateTime",
    "Decimal",
    "Float",
    "Int",
    "Json",
    "String",
]);
const AUTO_MANAGED_FIELDS = new Set(["created_at", "updated_at", "deleted_at", "created_by", "updated_by"]);
const PRIVATE_FIELDS = new Set(["password", "remember_token", "access_token", "refresh_token"]);
function stripLineComment(line) {
    const commentIndex = line.indexOf("//");
    return commentIndex === -1 ? line : line.slice(0, commentIndex);
}
function extractMapValue(line) {
    return line.match(/@@map\("([^"]+)"\)/)?.[1];
}
function normalizeIdentifier(value) {
    return value.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}
function toKebabCase(value) {
    return value
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .map((segment) => segment.toLowerCase())
        .join("-");
}
function toPascalCase(value) {
    return value
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
        .join("");
}
function toCamelCase(value) {
    const pascal = toPascalCase(value);
    return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}
function toPrismaDelegateName(modelName) {
    return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}
function parsePrismaSchema(schema) {
    const lines = schema.split(/\r?\n/);
    const enumNames = new Set();
    const models = [];
    for (let index = 0; index < lines.length; index += 1) {
        const line = stripLineComment(lines[index]).trim();
        const blockMatch = line.match(/^(model|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/);
        if (!blockMatch)
            continue;
        const blockKind = blockMatch[1];
        const blockName = blockMatch[2];
        const blockLines = [];
        for (index += 1; index < lines.length; index += 1) {
            const blockLine = stripLineComment(lines[index]).trim();
            if (blockLine === "}")
                break;
            blockLines.push(blockLine);
        }
        if (blockKind === "enum") {
            enumNames.add(blockName);
            continue;
        }
        let dbName;
        const fields = [];
        blockLines.forEach((blockLine) => {
            if (!blockLine)
                return;
            if (blockLine.startsWith("@@map(")) {
                dbName = extractMapValue(blockLine);
                return;
            }
            if (blockLine.startsWith("@@"))
                return;
            const fieldMatch = blockLine.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([^\s]+)(.*)$/);
            if (!fieldMatch)
                return;
            const [, fieldName, rawType, attributes] = fieldMatch;
            const isList = rawType.endsWith("[]");
            const isOptional = rawType.endsWith("?");
            const type = rawType.replace(/\[\]$/, "").replace(/\?$/, "");
            const kind = enumNames.has(type)
                ? "enum"
                : SCALAR_TYPES.has(type) || type.startsWith("Unsupported(")
                    ? "scalar"
                    : "object";
            fields.push({
                hasDefault: /@default\(/.test(attributes),
                isId: /@id\b/.test(attributes),
                isList,
                isOptional,
                isUpdatedAt: /@updatedAt\b/.test(attributes),
                kind,
                name: fieldName,
                type,
            });
        });
        models.push({ name: blockName, dbName, fields });
    }
    return models;
}
function resolveModel(models, reference) {
    const exactMatch = models.find((model) => model.name === reference || model.dbName === reference);
    if (exactMatch)
        return exactMatch;
    const normalizedReference = normalizeIdentifier(reference);
    const matches = models.filter((model) => [model.name, model.dbName ?? ""].some((candidate) => normalizeIdentifier(candidate) === normalizedReference));
    return matches.length === 1 ? matches[0] : null;
}
function normalizeMethods(methods) {
    const allowed = new Set(["GET", "POST", "PUT", "DELETE"]);
    const fallback = ["GET"];
    const selected = (methods?.length ? methods : fallback).filter((method) => allowed.has(method));
    return Array.from(new Set(selected));
}
function toTsType(field) {
    if (field.kind === "object")
        return field.isList ? "any[]" : "any";
    const typeMap = {
        BigInt: "number",
        Decimal: "number",
        Float: "number",
        Int: "number",
        Boolean: "boolean",
        DateTime: "Date | string",
        Json: "Record<string, any>",
        Bytes: "string",
    };
    const type = typeMap[field.type] || "string";
    return field.isList ? `${type}[]` : type;
}
function getPublicFields(fields) {
    return fields.filter((field) => (field.kind === "scalar" || field.kind === "enum") &&
        !PRIVATE_FIELDS.has(field.name));
}
function getWritableFields(fields) {
    return fields.filter((field) => (field.kind === "scalar" || field.kind === "enum") &&
        !field.isId &&
        !field.isUpdatedAt &&
        !field.hasDefault &&
        !AUTO_MANAGED_FIELDS.has(field.name) &&
        !PRIVATE_FIELDS.has(field.name));
}
function getSearchFields(fields) {
    return fields.filter((field) => field.kind === "scalar" &&
        field.type === "String" &&
        !["image", "logo", "avatar", "thumbnail", "password"].includes(field.name));
}
function buildResponseDto(pascal, fields) {
    const lines = fields.map((field) => `  ${field.name}${field.isOptional ? "?" : ""}: ${toTsType(field)};`);
    return `export type Mobile${pascal}Entity = {\n${lines.join("\n")}\n};\n`;
}
function buildCreateDto(pascal, fields) {
    const lines = fields.map((field) => `  ${field.name}${field.isOptional ? "?" : ""}: ${toTsType(field)};`);
    return `export class CreateMobile${pascal}Dto {\n${lines.join("\n")}\n}\n`;
}
function buildUpdateDto(pascal, fields) {
    const lines = fields.map((field) => `  ${field.name}?: ${toTsType(field)};`);
    return `export class UpdateMobile${pascal}Dto {\n${lines.join("\n")}\n}\n`;
}
function buildMapper(moduleName, pascal, fields) {
    const lines = fields.map((field) => `      ${field.name}: entity.${field.name},`);
    return `import { Injectable } from '@nestjs/common';
import { Mobile${pascal}Entity } from './dto/mobile-${moduleName}.response';

@Injectable()
export class Mobile${pascal}Mapper {
  toResponse(entity: Mobile${pascal}Entity) {
    return {
${lines.join("\n")}
    };
  }

  toResponseList(entities: Mobile${pascal}Entity[]) {
    return entities.map((entity) => this.toResponse(entity));
  }
}
`;
}
function buildRepository(moduleName, pascal, prismaDelegate, fields, methods) {
    const hasGet = methods.includes("GET");
    const hasPost = methods.includes("POST");
    const hasPut = methods.includes("PUT");
    const hasDelete = methods.includes("DELETE");
    const createImport = hasPost ? `import { CreateMobile${pascal}Dto } from './dto/create-mobile-${moduleName}.dto';` : "";
    const updateImport = hasPut ? `import { UpdateMobile${pascal}Dto } from './dto/update-mobile-${moduleName}.dto';` : "";
    const searchLines = getSearchFields(fields)
        .map((field) => `        { ${field.name}: { contains: keyword } },`)
        .join("\n") || "        // { name: { contains: keyword } },";
    const findOne = (hasGet || hasPut || hasDelete)
        ? `
  findOne(id: number) {
    return this.prisma.${prismaDelegate}.findUnique({ where: { id } });
  }
`
        : "";
    const paginate = hasGet
        ? `
  async paginate(params: {
    page: number;
    tableSize: number;
    search?: string;
    sortBy?: string;
    sortType?: 'asc' | 'desc';
  }) {
    const { page, tableSize, search, sortBy = 'id', sortType = 'desc' } = params;
    const skip = (page - 1) * tableSize;
    const where: any = {};

    if (search?.trim()) {
      const keyword = search.trim();
      where.OR = [
${searchLines}
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.${prismaDelegate}.findMany({
        where,
        skip,
        take: tableSize,
        orderBy: { [sortBy]: sortType },
      }),
      this.prisma.${prismaDelegate}.count({ where }),
    ]);

    return {
      data,
      pagination: {
        currentPage: page,
        per_page: tableSize,
        total,
        from: total === 0 ? 0 : skip + 1,
        to: skip + data.length,
        last_page: Math.ceil(total / tableSize),
      },
    };
  }
`
        : "";
    const create = hasPost
        ? `
  create(dto: CreateMobile${pascal}Dto) {
    return this.prisma.${prismaDelegate}.create({ data: dto });
  }
`
        : "";
    const update = hasPut
        ? `
  update(id: number, dto: UpdateMobile${pascal}Dto) {
    return this.prisma.${prismaDelegate}.update({ where: { id }, data: dto });
  }
`
        : "";
    const remove = hasDelete
        ? `
  remove(id: number) {
    return this.prisma.${prismaDelegate}.delete({ where: { id } });
  }
`
        : "";
    return `import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
${createImport}
${updateImport}

@Injectable()
export class Mobile${pascal}Repository {
  constructor(private readonly prisma: PrismaService) {}
${findOne}${paginate}${create}${update}${remove}}
`;
}
function buildService(moduleName, pascal, methods) {
    const camel = toCamelCase(pascal);
    const hasGet = methods.includes("GET");
    const hasPost = methods.includes("POST");
    const hasPut = methods.includes("PUT");
    const hasDelete = methods.includes("DELETE");
    const createImport = hasPost ? `import { CreateMobile${pascal}Dto } from './dto/create-mobile-${moduleName}.dto';` : "";
    const updateImport = hasPut ? `import { UpdateMobile${pascal}Dto } from './dto/update-mobile-${moduleName}.dto';` : "";
    const findAll = hasGet
        ? `
  async findAll(params: {
    page?: number;
    tableSize?: number;
    search?: string;
    sortBy?: string;
    sortType?: 'asc' | 'desc';
  }) {
    try {
      const result = await this.${camel}Repository.paginate({
        page: params.page || 1,
        tableSize: params.tableSize || 10,
        search: params.search,
        sortBy: params.sortBy || 'id',
        sortType: params.sortType || 'desc',
      });

      return {
        data: this.${camel}Mapper.toResponseList(result.data),
        pagination: result.pagination,
      };
    } catch (e: any) {
      this.wf.logFile(e.message);
      throw new InternalServerErrorException(e.message);
    }
  }

  async findOne(id: number) {
    try {
      const data = await this.${camel}Repository.findOne(id);
      if (!data) throw new NotFoundException('${pascal} not found');
      return this.${camel}Mapper.toResponse(data);
    } catch (e: any) {
      this.wf.logFile(e.message);
      throw new InternalServerErrorException(e.message);
    }
  }
`
        : "";
    const create = hasPost
        ? `
  async create(dto: CreateMobile${pascal}Dto) {
    try {
      const data = await this.${camel}Repository.create(dto);
      return this.${camel}Mapper.toResponse(data);
    } catch (e: any) {
      this.wf.logFile(e.message);
      throw new InternalServerErrorException(e.message);
    }
  }
`
        : "";
    const update = hasPut
        ? `
  async update(id: number, dto: UpdateMobile${pascal}Dto) {
    try {
      const existing = await this.${camel}Repository.findOne(id);
      if (!existing) throw new NotFoundException('${pascal} not found');

      const data = await this.${camel}Repository.update(id, dto);
      return this.${camel}Mapper.toResponse(data);
    } catch (e: any) {
      this.wf.logFile(e.message);
      throw new InternalServerErrorException(e.message);
    }
  }
`
        : "";
    const remove = hasDelete
        ? `
  async remove(id: number) {
    try {
      const existing = await this.${camel}Repository.findOne(id);
      if (!existing) throw new NotFoundException('${pascal} not found');

      return await this.${camel}Repository.remove(id);
    } catch (e: any) {
      this.wf.logFile(e.message);
      throw new InternalServerErrorException(e.message);
    }
  }
`
        : "";
    return `import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { FileService } from '../../../common/utils/file/file.service';
import { Mobile${pascal}Mapper } from './mobile-${moduleName}.mapper';
import { Mobile${pascal}Repository } from './mobile-${moduleName}.repository';
${createImport}
${updateImport}

@Injectable()
export class Mobile${pascal}Service {
  constructor(
    private readonly ${camel}Repository: Mobile${pascal}Repository,
    private readonly ${camel}Mapper: Mobile${pascal}Mapper,
    private readonly wf: FileService,
  ) {}
${findAll}${create}${update}${remove}}
`;
}
function buildController(moduleName, pascal, methods) {
    const camel = toCamelCase(pascal);
    const hasGet = methods.includes("GET");
    const hasPost = methods.includes("POST");
    const hasPut = methods.includes("PUT");
    const hasDelete = methods.includes("DELETE");
    const nestImports = new Set(["Controller"]);
    if (hasGet) {
        nestImports.add("Get");
        nestImports.add("Param");
        nestImports.add("ParseIntPipe");
        nestImports.add("Query");
    }
    if (hasPost) {
        nestImports.add("Body");
        nestImports.add("Post");
    }
    if (hasPut) {
        nestImports.add("Body");
        nestImports.add("Param");
        nestImports.add("ParseIntPipe");
        nestImports.add("Put");
    }
    if (hasDelete) {
        nestImports.add("Delete");
        nestImports.add("Param");
        nestImports.add("ParseIntPipe");
    }
    const createImport = hasPost ? `import { CreateMobile${pascal}Dto } from './dto/create-mobile-${moduleName}.dto';` : "";
    const updateImport = hasPut ? `import { UpdateMobile${pascal}Dto } from './dto/update-mobile-${moduleName}.dto';` : "";
    const getRoutes = hasGet
        ? `
  @Get()
  findAll(
    @Query('page') page: string,
    @Query('table_size') tableSize: string,
    @Query('search') search: string,
    @Query('sort_by') sortBy: string,
    @Query('sort_type') sortType: string,
  ) {
    return this.${camel}Service.findAll({
      page: Number(page) || 1,
      tableSize: Number(tableSize) || 10,
      search,
      sortBy: sortBy || 'id',
      sortType: (sortType as 'asc' | 'desc') || 'desc',
    });
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.${camel}Service.findOne(id);
  }
`
        : "";
    const postRoute = hasPost
        ? `
  @Post()
  create(@Body() dto: CreateMobile${pascal}Dto) {
    return this.${camel}Service.create(dto);
  }
`
        : "";
    const putRoute = hasPut
        ? `
  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMobile${pascal}Dto) {
    return this.${camel}Service.update(id, dto);
  }
`
        : "";
    const deleteRoute = hasDelete
        ? `
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.${camel}Service.remove(id);
  }
`
        : "";
    return `import { ${Array.from(nestImports).sort().join(", ")} } from '@nestjs/common';
import { Mobile${pascal}Service } from './mobile-${moduleName}.service';
${createImport}
${updateImport}

@Controller('mobile/${moduleName}')
export class Mobile${pascal}Controller {
  constructor(private readonly ${camel}Service: Mobile${pascal}Service) {}
${getRoutes}${postRoute}${putRoute}${deleteRoute}}
`;
}
function buildModule(moduleName, pascal) {
    return `import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';
import { Mobile${pascal}Controller } from './mobile-${moduleName}.controller';
import { Mobile${pascal}Mapper } from './mobile-${moduleName}.mapper';
import { Mobile${pascal}Repository } from './mobile-${moduleName}.repository';
import { Mobile${pascal}Service } from './mobile-${moduleName}.service';

@Module({
  imports: [PrismaModule],
  controllers: [Mobile${pascal}Controller],
  providers: [Mobile${pascal}Service, Mobile${pascal}Repository, Mobile${pascal}Mapper],
  exports: [Mobile${pascal}Service],
})
export class Mobile${pascal}Module {}
`;
}
async function generateMobileApi(rootDir, input) {
    const moduleName = toKebabCase(input.moduleName);
    const tableReference = input.tableName || input.moduleName;
    const methods = normalizeMethods(input.methods);
    const schemaPath = path.join(rootDir, "prisma", "schema.prisma");
    if (!fs.existsSync(schemaPath)) {
        throw new Error("schema.prisma not found in project");
    }
    const models = parsePrismaSchema(fs.readFileSync(schemaPath, "utf8"));
    const resolvedModel = resolveModel(models, tableReference);
    if (!resolvedModel) {
        throw new Error(`Model "${tableReference}" not found in schema.prisma`);
    }
    const pascal = toPascalCase(moduleName);
    const prismaDelegate = toPrismaDelegateName(resolvedModel.name);
    const publicFields = getPublicFields(resolvedModel.fields);
    const writableFields = getWritableFields(resolvedModel.fields);
    const baseDir = path.join(rootDir, "src", "api", "mobile", moduleName);
    const templates = {
        [`dto/mobile-${moduleName}.response.ts`]: buildResponseDto(pascal, publicFields),
        [`mobile-${moduleName}.controller.ts`]: buildController(moduleName, pascal, methods),
        [`mobile-${moduleName}.mapper.ts`]: buildMapper(moduleName, pascal, publicFields),
        [`mobile-${moduleName}.repository.ts`]: buildRepository(moduleName, pascal, prismaDelegate, resolvedModel.fields, methods),
        [`mobile-${moduleName}.service.ts`]: buildService(moduleName, pascal, methods),
        [`mobile-${moduleName}.module.ts`]: buildModule(moduleName, pascal),
    };
    if (methods.includes("POST")) {
        templates[`dto/create-mobile-${moduleName}.dto.ts`] = buildCreateDto(pascal, writableFields);
    }
    if (methods.includes("PUT")) {
        templates[`dto/update-mobile-${moduleName}.dto.ts`] = buildUpdateDto(pascal, writableFields);
    }
    Object.entries(templates).forEach(([file, content]) => {
        const filePath = path.join(baseDir, file);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, content);
    });
    return {
        moduleName,
        table: resolvedModel.name,
        methods,
        path: baseDir,
    };
}
//# sourceMappingURL=mobile-api.js.map