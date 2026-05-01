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
exports.syncPrismaFields = syncPrismaFields;
exports.generateCoreModule = generateCoreModule;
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
const AUTO_MANAGED_FIELDS = new Set(["created_at", "updated_at"]);
function parsePrismaSchema(schema) {
    const lines = schema.split(/\r?\n/);
    const blocks = [];
    for (let index = 0; index < lines.length; index += 1) {
        const line = stripLineComment(lines[index]).trim();
        const blockMatch = line.match(/^(model|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/);
        if (!blockMatch) {
            continue;
        }
        const block = {
            kind: blockMatch[1],
            name: blockMatch[2],
            lines: [],
        };
        for (index += 1; index < lines.length; index += 1) {
            const blockLine = stripLineComment(lines[index]).trim();
            if (blockLine === "}") {
                break;
            }
            block.lines.push(blockLine);
        }
        blocks.push(block);
    }
    const enums = blocks
        .filter((block) => block.kind === "enum")
        .map(parseEnumBlock)
        .reduce((map, entry) => map.set(entry.name, entry), new Map());
    const models = blocks
        .filter((block) => block.kind === "model")
        .map((block) => parseModelBlock(block, enums));
    return { enums, models };
}
function parseEnumBlock(block) {
    const values = block.lines
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("@@"))
        .map((line) => line.split(/\s+/)[0]);
    return {
        name: block.name,
        values,
    };
}
function parseModelBlock(block, enums) {
    const fields = [];
    let dbName;
    block.lines.forEach((line) => {
        if (!line) {
            return;
        }
        if (line.startsWith("@@map(")) {
            dbName = extractMapValue(line);
            return;
        }
        if (line.startsWith("@@")) {
            return;
        }
        const fieldMatch = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([^\s]+)(.*)$/);
        if (!fieldMatch) {
            return;
        }
        const [, name, rawType, attributes] = fieldMatch;
        const isList = rawType.endsWith("[]");
        const isOptional = rawType.endsWith("?");
        const type = rawType.replace(/\[\]$/, "").replace(/\?$/, "");
        const kind = inferFieldKind(type, enums);
        fields.push({
            hasDefault: /@default\(/.test(attributes),
            isId: /@id\b/.test(attributes),
            isList,
            isOptional,
            isUpdatedAt: /@updatedAt\b/.test(attributes),
            kind,
            name,
            type,
        });
    });
    return {
        dbName,
        fields,
        name: block.name,
    };
}
function inferFieldKind(type, enums) {
    if (enums.has(type)) {
        return "enum";
    }
    if (SCALAR_TYPES.has(type) || type.startsWith("Unsupported(")) {
        return "scalar";
    }
    return "object";
}
function stripLineComment(line) {
    const commentIndex = line.indexOf("//");
    if (commentIndex === -1) {
        return line;
    }
    return line.slice(0, commentIndex);
}
function extractMapValue(line) {
    const match = line.match(/@@map\("([^"]+)"\)/);
    return match?.[1];
}
function resolveModel(models, reference) {
    const exactMatch = models.find((model) => model.name === reference || model.dbName === reference);
    if (exactMatch) {
        return exactMatch;
    }
    const normalizedReference = normalizeIdentifier(reference);
    const normalizedMatches = models.filter((model) => [model.name, model.dbName ?? ""].some((candidate) => normalizeIdentifier(candidate) === normalizedReference));
    if (normalizedMatches.length === 1) {
        return normalizedMatches[0];
    }
    return null;
}
function normalizeIdentifier(value) {
    return value.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}
function toPascalCase(value) {
    return value
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
        .join("");
}
function toPrismaDelegateName(modelName) {
    return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}
function shouldIncludeDtoField(field) {
    return ((field.kind === "scalar" || field.kind === "enum") &&
        !AUTO_MANAGED_FIELDS.has(field.name) &&
        !field.isUpdatedAt);
}
function isStatusField(field) {
    return (field.name === "status" &&
        (field.kind === "enum" ||
            (field.kind === "scalar" && ["BigInt", "Int"].includes(field.type))));
}
function isFieldRequired(field, forceRequired = false) {
    if (forceRequired) {
        return true;
    }
    if (field.isId) {
        return false;
    }
    if (field.isOptional || field.hasDefault || field.isUpdatedAt) {
        return false;
    }
    return true;
}
function buildTemplates(context) {
    const templates = {
        [`dto/${context.moduleName}.dto.ts`]: buildDtoFile(context),
        [`dto/create-${context.moduleName}.dto.ts`]: buildCreateDtoFile(context),
        [`dto/update-${context.moduleName}.dto.ts`]: buildUpdateDtoFile(context),
        [`dto/respone-${context.moduleName}.dto.ts`]: buildResponseDtoFile(context),
        [`${context.moduleName}.controller.ts`]: buildControllerFile(context),
        [`${context.moduleName}.mapper.ts`]: buildMapperFile(context),
        [`${context.moduleName}.repository.ts`]: buildRepositoryFile(context),
        [`${context.moduleName}.service.ts`]: buildServiceFile(context),
        [`${context.moduleName}.module.ts`]: buildModuleFile(context),
    };
    if (context.hasIdField) {
        templates[`dto/delete-${context.moduleName}.dto.ts`] =
            buildSingleFieldDtoFile(`Delete${context.pascal}Dto`, context.dtoFields.find((field) => field.name === "id"), context.enums);
    }
    if (context.hasStatusField) {
        templates[`dto/update-status-${context.moduleName}.dto.ts`] =
            buildSingleFieldDtoFile(`UpdateStatus${context.pascal}Dto`, context.dtoFields.find((field) => field.name === "status"), context.enums);
    }
    return templates;
}
function buildDtoFile(context) {
    const validatorImports = new Set();
    const enumNames = new Set();
    let needsStatusImport = false;
    let needsTransformerType = false;
    const properties = context.dtoFields.map((field) => {
        const property = buildDtoProperty(field, context.enums, false);
        property.validatorImports.forEach((item) => validatorImports.add(item));
        property.enumNames.forEach((item) => enumNames.add(item));
        needsStatusImport = needsStatusImport || property.needsStatusImport;
        needsTransformerType =
            needsTransformerType || property.needsTransformerType;
        return property.lines;
    });
    const sections = [
        buildDtoImports({
            needsStatusImport,
            needsTransformerType,
            validatorImports,
        }),
        buildDtoEnumSupport(enumNames, context.enums),
        `export class ${context.pascal}Dto {\n${properties.join("\n\n")}\n}`,
    ];
    return joinSections(sections);
}
function buildCreateDtoFile(context) {
    if (!context.hasIdField) {
        return joinSections([
            `import { ${context.pascal}Dto } from './${context.moduleName}.dto';`,
            `export class Create${context.pascal}Dto extends ${context.pascal}Dto {}`,
        ]);
    }
    return joinSections([
        `import { OmitType } from '@nestjs/mapped-types';`,
        `import { ${context.pascal}Dto } from './${context.moduleName}.dto';`,
        `export class Create${context.pascal}Dto extends OmitType(${context.pascal}Dto, ['id'] as const) {}`,
    ]);
}
function buildUpdateDtoFile(context) {
    return joinSections([
        `import { ${context.pascal}Dto } from './${context.moduleName}.dto';`,
        `export class Update${context.pascal}Dto extends ${context.pascal}Dto {}`,
    ]);
}
function buildSingleFieldDtoFile(className, field, enums) {
    const property = buildDtoProperty(field, enums, true);
    return joinSections([
        buildDtoImports({
            needsStatusImport: property.needsStatusImport,
            needsTransformerType: property.needsTransformerType,
            validatorImports: property.validatorImports,
        }),
        buildDtoEnumSupport(property.enumNames, enums),
        `export class ${className} {\n${property.lines}\n}`,
    ]);
}
function buildResponseDtoFile(context) {
    const enumNames = new Set();
    const lines = context.responseFields.map((field) => {
        if (field.kind === "enum" && !isStatusField(field)) {
            enumNames.add(field.type);
        }
        return `    ${field.name}${isResponseFieldOptional(field) ? "?" : ""}: ${getResponseType(field)};`;
    });
    const sections = [
        buildResponseImports(context.responseFields),
        buildResponseEnumSupport(enumNames, context.enums),
        `export type ${context.pascal}Entity = {\n${lines.join("\n")}\n};`,
    ];
    return joinSections(sections);
}
function buildControllerFile(context) {
    const statusImport = context.hasStatusField
        ? `import { UpdateStatus${context.pascal}Dto } from './dto/update-status-${context.moduleName}.dto';`
        : "";
    const updateStatusRoute = context.hasStatusField
        ? `
    @Put(':id/status')
    @Permission(${context.pascal}Controller.MODULE_KEY, PermissionAction.UPDATE)
    updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateStatus${context.pascal}Dto) {
        return this.${toPrismaDelegateName(context.pascal)}Service.updateStatus(id, dto);
    }
`
        : "";
    return joinSections([
        `import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseIntPipe,
    Post,
    Put,
    Query,
    UseGuards,
} from '@nestjs/common';
import { ${context.pascal}Service } from './${context.moduleName}.service';
import { Create${context.pascal}Dto } from './dto/create-${context.moduleName}.dto';
import { Update${context.pascal}Dto } from './dto/update-${context.moduleName}.dto';
${statusImport}
import { PermissionAction } from '../permission/dto/permission-action.enum';
import { Permission } from '../permission/permission.decorator';
import { PermissionGuard } from '../permission/permission.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('${context.moduleName}')
export class ${context.pascal}Controller {
    static MODULE_KEY = '${toPrismaDelegateName(context.pascal)}';

    constructor(private readonly ${toPrismaDelegateName(context.pascal)}Service: ${context.pascal}Service) {}

    @Get()
    @Permission(${context.pascal}Controller.MODULE_KEY, PermissionAction.VIEW)
    async get(
        @Query('page') page: string,
        @Query('table_size') tableSize: string,
        @Query('filter') filter: string,
        @Query('sort_by') sortBy: string,
        @Query('sort_type') sortType: string,
    ) {
        return this.${toPrismaDelegateName(context.pascal)}Service.findAll({
            page: Number(page) || 1,
            tableSize: Number(tableSize) || 10,
            filter: filter ? JSON.parse(filter) : {},
            sortBy: sortBy || 'id',
            sortType: (sortType as 'asc' | 'desc') || 'desc',
        });
    }

    @Get(':id')
    @Permission(${context.pascal}Controller.MODULE_KEY, PermissionAction.VIEW)
    findOne(@Param('id', ParseIntPipe) id: number) {
        return this.${toPrismaDelegateName(context.pascal)}Service.findOne(id);
    }

    @Post()
    @Permission(${context.pascal}Controller.MODULE_KEY, PermissionAction.CREATE)
    create(@Body() dto: Create${context.pascal}Dto) {
        return this.${toPrismaDelegateName(context.pascal)}Service.create(dto);
    }

    @Put(':id')
    @Permission(${context.pascal}Controller.MODULE_KEY, PermissionAction.UPDATE)
    update(@Param('id', ParseIntPipe) id: number, @Body() dto: Update${context.pascal}Dto) {
        return this.${toPrismaDelegateName(context.pascal)}Service.update(id, dto);
    }${updateStatusRoute}
    @Delete(':id')
    @Permission(${context.pascal}Controller.MODULE_KEY, PermissionAction.DELETE)
    remove(@Param('id', ParseIntPipe) id: number) {
        return this.${toPrismaDelegateName(context.pascal)}Service.remove(id);
    }
}`,
    ]);
}
function buildMapperFile(context) {
    const responseLines = context.responseFields.map((field) => `            ${field.name}: entity.${field.name},`);
    return joinSections([
        `import { Injectable } from '@nestjs/common';
import { ${context.pascal}Entity } from './dto/respone-${context.moduleName}.dto';

@Injectable()
export class ${context.pascal}Mapper {
    toResponse(entity: ${context.pascal}Entity) {
        return {
${responseLines.join("\n")}
        };
    }

    toResponseList(entities: ${context.pascal}Entity[]) {
        return entities.map((entity) => this.toResponse(entity));
    }
}`,
    ]);
}
function buildRepositoryFile(context) {
    const statusImport = context.hasStatusField
        ? `import { UpdateStatus${context.pascal}Dto } from './dto/update-status-${context.moduleName}.dto';`
        : "";
    const updateStatusMethod = context.hasStatusField
        ? `
    updateStatus(id: number, dto: UpdateStatus${context.pascal}Dto) {
        return this.prisma.${context.prismaDelegate}.update({
            where: { id },
            data: {
                status: dto.status,
            },
        });
    }
`
        : "";
    return joinSections([
        `import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Create${context.pascal}Dto } from './dto/create-${context.moduleName}.dto';
import { Update${context.pascal}Dto } from './dto/update-${context.moduleName}.dto';
${statusImport}

@Injectable()
export class ${context.pascal}Repository {
    constructor(private readonly prisma: PrismaService) {}

    findAll() {
        return this.prisma.${context.prismaDelegate}.findMany();
    }

    findOne(id: number) {
        return this.prisma.${context.prismaDelegate}.findUnique({ where: { id } });
    }

    create(dto: Create${context.pascal}Dto) {
        return this.prisma.${context.prismaDelegate}.create({ data: dto });
    }

    update(id: number, dto: Update${context.pascal}Dto) {
        return this.prisma.${context.prismaDelegate}.update({ where: { id }, data: dto });
    }${updateStatusMethod}
    remove(id: number) {
        return this.prisma.${context.prismaDelegate}.delete({ where: { id } });
    }

    async paginate(params: {
        page: number;
        tableSize: number;
        filter?: { search?: string };
        sortBy?: string;
        sortType?: 'asc' | 'desc';
    }) {
        const { page, tableSize, filter = {}, sortBy = 'id', sortType = 'desc' } = params;
        const skip = (page - 1) * tableSize;

        const where: any = {};

        if (filter?.search?.trim()) {
            const keyword = filter.search.trim();

            where.OR = [
                // Add searchable fields here
                // {
                //     name: {
                //         contains: keyword,
                //     },
                // },
            ];
        }

        const [data, total] = await Promise.all([
            this.prisma.${context.prismaDelegate}.findMany({
                where,
                skip,
                take: tableSize,
                orderBy: {
                    [sortBy]: sortType,
                },
            }),
            this.prisma.${context.prismaDelegate}.count({ where }),
        ]);

        const from = total === 0 ? 0 : skip + 1;
        const to = skip + data.length;
        const last_page = Math.ceil(total / tableSize);

        return {
            data,
            total,
            from,
            to,
            last_page,
        };
    }
}`,
    ]);
}
function buildServiceFile(context) {
    const cloudflareImport = context.hasImageField
        ? `import { CloudflareService } from '../../common/service/cloudflare.service';`
        : "";
    const statusImport = context.hasStatusField
        ? `import { UpdateStatus${context.pascal}Dto } from './dto/update-status-${context.moduleName}.dto';`
        : "";
    const statusMethod = context.hasStatusField
        ? `
    async updateStatus(id: number, dto: UpdateStatus${context.pascal}Dto) {
        try {
            await this.findOne(id);
            const data = await this.${toPrismaDelegateName(context.pascal)}Repository.updateStatus(id, dto);
            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.UPDATE_STATUS,
                description: \`Updated status of ${context.pascal} \${data.id}\`,
                subjectId: data.id,
                properties: dto,
            });
            return this.${toPrismaDelegateName(context.pascal)}Mapper.toResponse(data);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }
`
        : "";
    const serviceConstructorArgs = [
        `private readonly ${toPrismaDelegateName(context.pascal)}Repository: ${context.pascal}Repository,`,
        `private readonly ${toPrismaDelegateName(context.pascal)}Mapper: ${context.pascal}Mapper,`,
        `private readonly wf: FileService,`,
        `private readonly userLogService: UserLogService,`,
    ];
    if (context.hasImageField) {
        serviceConstructorArgs.push(`private readonly r2: CloudflareService,`);
    }
    return joinSections([
        `import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
${cloudflareImport}
import { FileService } from '../../common/utils/file/file.service';
import { ${context.pascal}Mapper } from './${context.moduleName}.mapper';
import { ${context.pascal}Repository } from './${context.moduleName}.repository';
import { Create${context.pascal}Dto } from './dto/create-${context.moduleName}.dto';
import { Update${context.pascal}Dto } from './dto/update-${context.moduleName}.dto';
${statusImport}
import { Activity } from '../user-log/dto/activity.dto';
import { UserLogService } from '../user-log/user-log.service';

@Injectable()
export class ${context.pascal}Service {
    constructor(
        ${serviceConstructorArgs.join("\n        ")}
    ) {}

    async findAll(params: {
        page?: number;
        tableSize?: number;
        filter?: { search?: string };
        sortBy?: string;
        sortType?: 'asc' | 'desc';
    }) {
        try {
            const {
                page = 1,
                tableSize = 10,
                filter = {},
                sortBy = 'id',
                sortType = 'desc',
            } = params;

            const result = await this.${toPrismaDelegateName(context.pascal)}Repository.paginate({
                page,
                tableSize,
                filter,
                sortBy,
                sortType,
            });

            return {
                data: this.${toPrismaDelegateName(context.pascal)}Mapper.toResponseList(result.data),
                pagination: {
                    currentPage: page,
                    per_page: tableSize,
                    total: result.total,
                    from: result.from,
                    to: result.to,
                    last_page: result.last_page,
                },
            };
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }

    async findOne(id: number) {
        try {
            const data = await this.${toPrismaDelegateName(context.pascal)}Repository.findOne(id);

            if (!data) throw new NotFoundException('${context.pascal} not found');

            return this.${toPrismaDelegateName(context.pascal)}Mapper.toResponse(data);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }

${buildCreateMethod(context)}

${buildUpdateMethod(context)}
${statusMethod}
${buildRemoveMethod(context)}
}`,
    ]);
}
function buildCreateMethod(context) {
    if (!context.hasImageField) {
        return `    async create(dto: Create${context.pascal}Dto) {
        try {
            const data = await this.${toPrismaDelegateName(context.pascal)}Repository.create(dto);
            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.CREATE,
                description: \`Created ${context.pascal} \${data.id}\`,
                subjectId: data.id,
                properties: dto,
            });
            return this.${toPrismaDelegateName(context.pascal)}Mapper.toResponse(data);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }`;
    }
    return `    async create(dto: Create${context.pascal}Dto) {
        try {
            const imageBase64 = dto.image;
            dto.image = '';
            const data = await this.${toPrismaDelegateName(context.pascal)}Repository.create(dto);

            if (imageBase64) {
                const upload = await this.r2.uploadBase64(imageBase64, '${toPrismaDelegateName(context.pascal)}', data.id);

                await this.${toPrismaDelegateName(context.pascal)}Repository.update(data.id, {
                    ...data,
                    image: upload.key,
                } as Update${context.pascal}Dto);

                data.image = upload.key;
            }

            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.CREATE,
                description: \`Created ${context.pascal} \${data.id}\`,
                subjectId: data.id,
                properties: dto,
            });

            return this.${toPrismaDelegateName(context.pascal)}Mapper.toResponse(data);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }`;
}
function buildUpdateMethod(context) {
    if (!context.hasImageField) {
        return `    async update(id: number, dto: Update${context.pascal}Dto) {
        try {
            const existing = await this.findOne(id);
            const data = await this.${toPrismaDelegateName(context.pascal)}Repository.update(id, dto);
            const changes = await this.userLogService.getChanges(existing, dto);

            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.UPDATE,
                description: \`Updated ${context.pascal} \${data.id}\`,
                subjectId: data.id,
                properties: changes,
            });

            return this.${toPrismaDelegateName(context.pascal)}Mapper.toResponse(data);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }`;
    }
    return `    async update(id: number, dto: Update${context.pascal}Dto) {
        try {
            const existing = await this.findOne(id);

            if (dto.image && dto.image.startsWith('data:image')) {
                const oldKey = existing.image ? this.r2.extractKeyFromUrl(existing.image) : undefined;
                const upload = await this.r2.updateBase64Image(
                    dto.image,
                    '${toPrismaDelegateName(context.pascal)}',
                    id,
                    oldKey,
                );

                dto.image = upload.key;
            } else if (dto.image === null) {
                if (existing.image) {
                    const oldKey = this.r2.extractKeyFromUrl(existing.image);
                    await this.r2.deleteFile(oldKey);
                }

                dto.image = '';
            } else {
                dto.image = existing.image ?? undefined;
            }

            const data = await this.${toPrismaDelegateName(context.pascal)}Repository.update(id, dto);
            const changes = await this.userLogService.getChanges(existing, dto);

            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.UPDATE,
                description: \`Updated ${context.pascal} \${data.id}\`,
                subjectId: data.id,
                properties: changes,
            });

            return this.${toPrismaDelegateName(context.pascal)}Mapper.toResponse(data);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }`;
}
function buildRemoveMethod(context) {
    if (!context.hasImageField) {
        return `    async remove(id: number) {
        try {
            const existing = await this.findOne(id);
            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.DELETE,
                description: \`Deleted ${context.pascal} \${existing.id}\`,
                subjectId: existing.id,
            });
            return await this.${toPrismaDelegateName(context.pascal)}Repository.remove(id);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }`;
    }
    return `    async remove(id: number) {
        try {
            const existing = await this.findOne(id);

            if (existing.image) {
                const key = this.r2.extractKeyFromUrl(existing.image);
                await this.r2.deleteFile(key);
            }

            await this.userLogService.log({
                module: '${context.pascal}',
                action: Activity.DELETE,
                description: \`Deleted ${context.pascal} \${existing.id}\`,
                subjectId: existing.id,
            });

            return await this.${toPrismaDelegateName(context.pascal)}Repository.remove(id);
        } catch (e: any) {
            this.wf.logFile(e.message);
            throw new InternalServerErrorException(e.message);
        }
    }`;
}
function buildModuleFile(context) {
    return joinSections([
        `import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { PermissionModule } from '../permission/permission.module';
import { UserLogModule } from '../user-log/user-log.module';
import { ${context.pascal}Controller } from './${context.moduleName}.controller';
import { ${context.pascal}Mapper } from './${context.moduleName}.mapper';
import { ${context.pascal}Repository } from './${context.moduleName}.repository';
import { ${context.pascal}Service } from './${context.moduleName}.service';

@Module({
    imports: [PrismaModule, UserLogModule, PermissionModule],
    controllers: [${context.pascal}Controller],
    providers: [${context.pascal}Service, ${context.pascal}Repository, ${context.pascal}Mapper],
    exports: [${context.pascal}Service],
})
export class ${context.pascal}Module {}`,
    ]);
}
function buildDtoProperty(field, enums, forceRequired) {
    const validatorImports = new Set();
    const enumNames = new Set();
    const required = isFieldRequired(field, forceRequired);
    const decorators = [];
    let needsStatusImport = false;
    let needsTransformerType = false;
    if (!required) {
        validatorImports.add("IsOptional");
        decorators.push(`@IsOptional()`);
    }
    if (field.isList) {
        validatorImports.add("IsArray");
        decorators.push(`@IsArray()`);
        if (required) {
            validatorImports.add("ArrayNotEmpty");
            decorators.push(`@ArrayNotEmpty()`);
        }
        const arrayDecorator = buildArrayDecorator(field, validatorImports, enumNames);
        if (arrayDecorator.needsStatusImport) {
            needsStatusImport = true;
        }
        if (arrayDecorator.needsTransformerType) {
            needsTransformerType = true;
        }
        decorators.push(...arrayDecorator.lines);
    }
    else {
        const scalarDecorator = buildScalarDecorator(field, required, validatorImports, enumNames, enums);
        if (scalarDecorator.needsStatusImport) {
            needsStatusImport = true;
        }
        if (scalarDecorator.needsTransformerType) {
            needsTransformerType = true;
        }
        decorators.push(...scalarDecorator.lines);
    }
    return {
        enumNames,
        lines: decorators.map((line) => `    ${line}`).join("\n") +
            `\n    ${field.name}${required ? "!" : "?"}: ${getDtoType(field)};`,
        needsStatusImport,
        needsTransformerType,
        validatorImports,
    };
}
function buildArrayDecorator(field, validatorImports, enumNames) {
    const lines = [];
    let needsStatusImport = false;
    let needsTransformerType = false;
    if (isStatusField(field)) {
        validatorImports.add("IsEnum");
        lines.push(`@IsEnum(Status, { each: true })`);
        needsStatusImport = true;
        return { lines, needsStatusImport, needsTransformerType };
    }
    if (field.kind === "enum") {
        validatorImports.add("IsIn");
        enumNames.add(field.type);
        lines.push(`@IsIn(${getEnumValuesName(field.type)}, { each: true })`);
        return { lines, needsStatusImport, needsTransformerType };
    }
    switch (field.type) {
        case "BigInt":
        case "Int":
            validatorImports.add("IsInt");
            needsTransformerType = true;
            lines.push(`@Type(() => Number)`);
            lines.push(`@IsInt({ each: true })`);
            break;
        case "Decimal":
        case "Float":
            validatorImports.add("IsNumber");
            needsTransformerType = true;
            lines.push(`@Type(() => Number)`);
            lines.push(`@IsNumber({}, { each: true })`);
            break;
        case "Boolean":
            validatorImports.add("IsBoolean");
            lines.push(`@IsBoolean({ each: true })`);
            break;
        case "DateTime":
            validatorImports.add("IsDate");
            needsTransformerType = true;
            lines.push(`@Type(() => Date)`);
            lines.push(`@IsDate({ each: true })`);
            break;
        case "Json":
            validatorImports.add("IsObject");
            lines.push(`@IsObject({ each: true })`);
            break;
        default:
            validatorImports.add("IsString");
            lines.push(`@IsString({ each: true })`);
            break;
    }
    return { lines, needsStatusImport, needsTransformerType };
}
function buildScalarDecorator(field, required, validatorImports, enumNames, enums) {
    const lines = [];
    let needsStatusImport = false;
    let needsTransformerType = false;
    if (isStatusField(field)) {
        validatorImports.add("IsEnum");
        needsTransformerType = true;
        needsStatusImport = true;
        lines.push(`@Type(() => Number)`);
        lines.push(`@IsEnum(Status)`);
        if (required) {
            validatorImports.add("IsNotEmpty");
            lines.push(`@IsNotEmpty()`);
        }
        return { lines, needsStatusImport, needsTransformerType };
    }
    if (field.kind === "enum") {
        if (!enums.has(field.type)) {
            validatorImports.add("IsString");
            lines.push(`@IsString()`);
        }
        else {
            validatorImports.add("IsIn");
            enumNames.add(field.type);
            lines.push(`@IsIn(${getEnumValuesName(field.type)})`);
        }
        if (required) {
            validatorImports.add("IsNotEmpty");
            lines.push(`@IsNotEmpty()`);
        }
        return { lines, needsStatusImport, needsTransformerType };
    }
    switch (field.type) {
        case "BigInt":
        case "Int":
            validatorImports.add("IsInt");
            needsTransformerType = true;
            lines.push(`@Type(() => Number)`);
            lines.push(`@IsInt()`);
            break;
        case "Decimal":
        case "Float":
            validatorImports.add("IsNumber");
            needsTransformerType = true;
            lines.push(`@Type(() => Number)`);
            lines.push(`@IsNumber()`);
            break;
        case "Boolean":
            validatorImports.add("IsBoolean");
            lines.push(`@IsBoolean()`);
            break;
        case "DateTime":
            validatorImports.add("IsDate");
            needsTransformerType = true;
            lines.push(`@Type(() => Date)`);
            lines.push(`@IsDate()`);
            break;
        case "Json":
            validatorImports.add("IsObject");
            lines.push(`@IsObject()`);
            break;
        default:
            validatorImports.add("IsString");
            lines.push(`@IsString()`);
            break;
    }
    if (required && field.type !== "Boolean") {
        validatorImports.add("IsNotEmpty");
        lines.push(`@IsNotEmpty()`);
    }
    return { lines, needsStatusImport, needsTransformerType };
}
function buildDtoImports(input) {
    const sections = [];
    if (input.needsTransformerType) {
        sections.push(`import { Type } from 'class-transformer';`);
    }
    if (input.validatorImports.size > 0) {
        sections.push(`import { ${Array.from(input.validatorImports).sort().join(", ")} } from 'class-validator';`);
    }
    if (input.needsStatusImport) {
        sections.push(`import { Status } from '../../../enum/status.enum';`);
    }
    return sections.join("\n");
}
function buildResponseImports(fields) {
    return fields.some((field) => isStatusField(field))
        ? `import { Status } from '../../../enum/status.enum';`
        : "";
}
function buildDtoEnumSupport(enumNames, enums) {
    const sections = Array.from(enumNames)
        .sort()
        .map((enumName) => {
        const values = enums.get(enumName)?.values ?? [];
        const literalValues = values.map((value) => `'${value}'`).join(", ");
        return `export const ${getEnumValuesName(enumName)} = [${literalValues}] as const;
export type ${getEnumTypeName(enumName)} = (typeof ${getEnumValuesName(enumName)})[number];`;
    });
    return sections.join("\n\n");
}
function buildResponseEnumSupport(enumNames, enums) {
    const sections = Array.from(enumNames)
        .sort()
        .map((enumName) => {
        const values = enums.get(enumName)?.values ?? [];
        return `export type ${getEnumTypeName(enumName)} = ${values
            .map((value) => `'${value}'`)
            .join(" | ")};`;
    });
    return sections.join("\n\n");
}
function getEnumValuesName(enumName) {
    return `${enumName}Values`;
}
function getEnumTypeName(enumName) {
    return `${enumName}Value`;
}
function getDtoType(field) {
    if (isStatusField(field)) {
        return field.isList ? "Status[]" : "Status";
    }
    if (field.kind === "enum") {
        const enumType = getEnumTypeName(field.type);
        return field.isList ? `${enumType}[]` : enumType;
    }
    return getTsType(field.type, field.kind, field.isList);
}
function getResponseType(field) {
    if (isStatusField(field)) {
        return field.isList ? "Status[]" : "Status";
    }
    if (field.kind === "enum") {
        const enumType = getEnumTypeName(field.type);
        return field.isList ? `${enumType}[]` : enumType;
    }
    return getTsType(field.type, field.kind, field.isList);
}
function getTsType(type, kind, isList) {
    let baseType = "string";
    if (kind === "object") {
        baseType = "any";
    }
    else {
        switch (type) {
            case "BigInt":
            case "Decimal":
            case "Float":
            case "Int":
                baseType = "number";
                break;
            case "Boolean":
                baseType = "boolean";
                break;
            case "DateTime":
                baseType = "Date";
                break;
            case "Json":
                baseType = "Record<string, any>";
                break;
            case "Bytes":
                baseType = "string";
                break;
            default:
                baseType = "string";
                break;
        }
    }
    return isList ? `${baseType}[]` : baseType;
}
function isResponseFieldOptional(field) {
    return field.isOptional || field.kind === "object";
}
function joinSections(sections) {
    return `${sections.filter(Boolean).join("\n\n")}\n`;
}
function syncPrismaFields(rootDir, tableName) {
    const schemaPath = path.join(rootDir, "prisma", "schema.prisma");
    if (!fs.existsSync(schemaPath)) {
        throw new Error("schema.prisma not found");
    }
    const schema = fs.readFileSync(schemaPath, "utf8");
    const { models } = parsePrismaSchema(schema);
    const model = resolveModel(models, tableName);
    if (!model) {
        throw new Error(`Model "${tableName}" not found in schema.prisma`);
    }
    return model.fields
        .filter((field) => field.kind === "scalar" || field.kind === "enum")
        .map((field) => ({
        name: field.name,
        type: field.type,
        optional: field.isOptional,
        list: field.isList,
        id: field.isId,
        default: field.hasDefault,
    }));
}
async function generateCoreModule(rootDir, input) {
    const moduleName = input.moduleName;
    const tableReference = input.tableName;
    const schemaPath = path.join(rootDir, "prisma", "schema.prisma");
    if (!fs.existsSync(schemaPath)) {
        throw new Error("schema.prisma not found in project");
    }
    const schema = fs.readFileSync(schemaPath, "utf8");
    const { enums, models } = parsePrismaSchema(schema);
    const resolvedModel = resolveModel(models, tableReference ?? moduleName);
    if (!resolvedModel) {
        throw new Error(`Model "${tableReference ?? moduleName}" not found in schema.prisma`);
    }
    const baseDir = path.join(rootDir, "src", "modules", moduleName);
    const pascal = toPascalCase(moduleName);
    const prismaDelegate = toPrismaDelegateName(resolvedModel.name);
    const dtoFields = resolvedModel.fields.filter(shouldIncludeDtoField);
    const responseFields = resolvedModel.fields;
    const context = {
        dtoFields,
        enums,
        hasIdField: dtoFields.some((f) => f.name === "id"),
        hasImageField: dtoFields.some((f) => f.name === "image"),
        hasStatusField: dtoFields.some((f) => f.name === "status"),
        moduleName,
        pascal,
        prismaDelegate,
        responseFields,
    };
    const templates = buildTemplates(context);
    Object.entries(templates).forEach(([file, content]) => {
        const filePath = path.join(baseDir, file);
        const dir = path.dirname(filePath);
        fs.mkdirSync(dir, { recursive: true });
        if (!fs.existsSync(filePath)) {
            fs.writeFileSync(filePath, content);
        }
    });
    return {
        moduleName,
        table: resolvedModel.name,
    };
}
//# sourceMappingURL=core.js.map