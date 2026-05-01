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
exports.createModuleScaffold = createModuleScaffold;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const TYPE_OPTIONS = [
    { key: "string", label: "string | null", tsType: "string | null", defaultValue: '""' },
    { key: "number", label: "number | null", tsType: "number | null", defaultValue: "null" },
    { key: "boolean", label: "boolean", tsType: "boolean", defaultValue: "false" },
    { key: "stringArray", label: "string[]", tsType: "string[]", defaultValue: "[]" },
    { key: "numberArray", label: "number[]", tsType: "number[]", defaultValue: "[]" },
    { key: "anyArray", label: "any[]", tsType: "any[]", defaultValue: "[]" },
    { key: "any", label: "any", tsType: "any", defaultValue: "null" },
];
const COMPONENT_OPTIONS = [
    { key: "text_input", label: "TextInput" },
    { key: "textarea_input", label: "TextareaInput" },
    { key: "custom_select", label: "CustomSelect" },
    { key: "custom_search_select", label: "CustomSearchSelect" },
    { key: "date_picker", label: "IDatePickerV2" },
    { key: "image_uploader", label: "ImageUploaderV2" },
    { key: "gallery_uploader", label: "GalleryUploaderR2" },
    { key: "file_uploader", label: "FileUploader" },
    { key: "checkbox", label: "CheckBox" },
    { key: "html_input", label: "HTML input" },
    { key: "html_textarea", label: "HTML textarea" },
];
const COMPONENT_LABELS = Object.fromEntries(COMPONENT_OPTIONS.map((option) => [option.key, option.label]));
const MENU_ICON_BY_KEYWORD = [
    { keywords: ["dashboard"], icon: "hugeicons:dashboard-square-03" },
    { keywords: ["notification"], icon: "mdi:bell-outline" },
    { keywords: ["company", "branch", "office"], icon: "tabler:building" },
    { keywords: ["banner", "slider", "carousel"], icon: "solar:posts-carousel-horizontal-line-duotone" },
    { keywords: ["customer", "user", "member"], icon: "solar:users-group-two-rounded-outline" },
    { keywords: ["land", "property", "feature", "investment"], icon: "solar:global-line-duotone" },
    { keywords: ["legal", "document", "contract"], icon: "mdi:gavel" },
    { keywords: ["logistic", "shipping", "partner"], icon: "solar:cart-large-2-line-duotone" },
    { keywords: ["life", "restaurant", "school", "shopping", "attraction"], icon: "solar:heart-pulse-line-duotone" },
    { keywords: ["service", "category"], icon: "solar:case-round-minimalistic-line-duotone" },
    { keywords: ["subscription", "plan", "function"], icon: "solar:crown-line-duotone" },
    { keywords: ["location", "province", "district", "commune", "village"], icon: "solar:map-point-line-duotone" },
    { keywords: ["setting", "config"], icon: "solar:settings-outline" },
    { keywords: ["developer", "module", "cloudflare", "ai"], icon: "ph:code-light" },
    { keywords: ["bank", "currency", "payment"], icon: "solar:wallet-money-line-duotone" },
    { keywords: ["image", "gallery", "photo"], icon: "solar:gallery-line-duotone" },
];
const toWords = (value) => String(value || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_\s]+/g, " ")
    .split(" ")
    .filter(Boolean);
const toKebabCase = (value) => toWords(value).map((word) => word.toLowerCase()).join("-");
const toSnakeCase = (value) => toWords(value).map((word) => word.toLowerCase()).join("_");
const toCamelCase = (value) => {
    const words = toWords(value);
    if (!words.length)
        return "";
    return (words[0].toLowerCase() +
        words
            .slice(1)
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(""));
};
const toPascalCase = (value) => toWords(value)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("");
const toConstCase = (value) => toWords(value).map((word) => word.toUpperCase()).join("_");
const toPosixPath = (value) => value.split(path.sep).join("/");
const toImportPath = (fromDir, toFile) => {
    let relativePath = path.relative(fromDir, toFile).replace(/\\/g, "/");
    if (!relativePath.startsWith(".")) {
        relativePath = `./${relativePath}`;
    }
    return relativePath.replace(/\.(ts|js|vue)$/, "");
};
const humanizeKey = (value) => toWords(value).join(" ").toLowerCase();
const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, "utf8"));
const getCompatibleType = (typeOption, componentKey) => {
    if (componentKey === "checkbox") {
        return TYPE_OPTIONS.find((option) => option.key === "boolean");
    }
    if (componentKey === "image_uploader") {
        return TYPE_OPTIONS.find((option) => option.key === "string");
    }
    if (componentKey === "gallery_uploader" || componentKey === "file_uploader") {
        return TYPE_OPTIONS.find((option) => option.key === "anyArray");
    }
    if (componentKey === "date_picker") {
        return TYPE_OPTIONS.find((option) => option.key === "string");
    }
    return typeOption;
};
const parseValidators = (rawValue = "") => {
    if (!rawValue.trim())
        return [];
    const validators = [];
    for (const token of rawValue.split(",").map((item) => item.trim()).filter(Boolean)) {
        if (["required", "email", "url", "numeric"].includes(token)) {
            validators.push({ name: token });
            continue;
        }
        if (token.startsWith("maxLength:")) {
            const value = Number(token.split(":")[1]);
            if (!Number.isNaN(value) && value > 0)
                validators.push({ name: "maxLength", arg: value });
            continue;
        }
        if (token.startsWith("minLength:")) {
            const value = Number(token.split(":")[1]);
            if (!Number.isNaN(value) && value > 0)
                validators.push({ name: "minLength", arg: value });
        }
    }
    return validators;
};
const uniqueByName = (items) => {
    const seen = new Set();
    return items.filter((item) => {
        const key = `${item.name}:${item.arg ?? ""}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
};
const writeFileIfMissing = (rootDir, filePath, content) => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const relativePath = toPosixPath(path.relative(rootDir, filePath));
    if (fs.existsSync(filePath)) {
        console.log(`skipped exists: ${relativePath}`);
        return false;
    }
    fs.writeFileSync(filePath, content);
    console.log(`created: ${relativePath}`);
    return true;
};
const findMenuGroup = (menuItems, childValue) => {
    if (!childValue)
        return null;
    const normalizedTarget = toSnakeCase(childValue);
    for (const item of menuItems) {
        if (item.type !== "sub")
            continue;
        const titleKey = toSnakeCase(item.title || "");
        const firstChild = item.children?.find((child) => typeof child.path === "string");
        const groupSegment = firstChild?.path?.split("/").filter(Boolean)[0] || titleKey;
        if (normalizedTarget === titleKey ||
            normalizedTarget === groupSegment ||
            normalizedTarget === toSnakeCase(groupSegment)) {
            return {
                item,
                titleKey,
                pathSegment: groupSegment,
            };
        }
    }
    return null;
};
const indentBlock = (value, spaces) => value
    .split("\n")
    .map((line) => `${" ".repeat(spaces)}${line}`)
    .join("\n");
const getTextInputFormat = (field) => {
    if (field.validators.some((validator) => validator.name === "email"))
        return "email";
    if (field.typeOption.key === "number")
        return "number";
    if (field.name.includes("phone"))
        return "phone";
    return "text";
};
const getHtmlInputType = (field) => {
    if (field.validators.some((validator) => validator.name === "email"))
        return "email";
    if (field.typeOption.key === "number")
        return "number";
    return "text";
};
const guessIcon = (ctx, moduleKey, childValue) => {
    if (ctx.iconArg)
        return ctx.iconArg;
    const searchText = `${moduleKey} ${childValue ?? ""}`.toLowerCase();
    for (const entry of MENU_ICON_BY_KEYWORD) {
        if (entry.keywords.some((keyword) => searchText.includes(keyword))) {
            return entry.icon;
        }
    }
    return "solar:widget-line-duotone";
};
const renderFieldTemplate = (field) => {
    const required = field.validators.some((validator) => validator.name === "required");
    const errorRef = `v$.${field.name}`;
    const textInputFormat = getTextInputFormat(field);
    const htmlInputType = getHtmlInputType(field);
    if (field.componentKey === "text_input") {
        return [
            `<TextInput`,
            `  v-model="form.${field.name}"`,
            `  :label="$t('${field.name}')"`,
            `  :placeholder="$t('${field.name}')"`,
            `  :required="${required}"`,
            `  format="${textInputFormat}"`,
            `  :error="${errorRef}.$error"`,
            `  :errorMessage="${errorRef}.$errors[0]?.$message"`,
            `/>`,
        ].join("\n");
    }
    if (field.componentKey === "textarea_input") {
        return [
            `<TextareaInput`,
            `  v-model="form.${field.name}"`,
            `  :label="$t('${field.name}')"`,
            `  :placeholder="$t('${field.name}')"`,
            `  :required="${required}"`,
            `  :rows="4"`,
            `  :error="${errorRef}.$error"`,
            `  :errorMessage="${errorRef}.$errors[0]?.$message"`,
            `/>`,
        ].join("\n");
    }
    if (field.componentKey === "custom_select") {
        return [
            `<CustomSelect`,
            `  v-model="form.${field.name}"`,
            `  :options="${field.optionsRef}"`,
            `  getValue="value"`,
            `  getLabel="label"`,
            `  :label="$t('${field.name}')"`,
            `  :required="${required}"`,
            `  :lableOption="$t('please_select')"`,
            `  :translateLabel="false"`,
            `  :resettable="false"`,
            `  :hasError="${errorRef}.$error"`,
            `/>`,
            `<div v-if="${errorRef}.$error" class="invalid-feedback d-block">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</div>`,
        ].join("\n");
    }
    if (field.componentKey === "custom_search_select") {
        return [
            `<CustomSearchSelect`,
            `  v-model="form.${field.name}"`,
            `  :options="${field.optionsRef}"`,
            `  getValue="value"`,
            `  getLabel="label"`,
            `  :label="$t('${field.name}')"`,
            `  :required="${required}"`,
            `  :lableOption="$t('please_select')"`,
            `  :translateLabel="false"`,
            `  :resettable="false"`,
            `  :hasError="${errorRef}.$error"`,
            `  :errorMessage="${errorRef}.$errors[0]?.$message"`,
            `  searchable`,
            `/>`,
        ].join("\n");
    }
    if (field.componentKey === "date_picker") {
        return [
            `<label class="${required ? "required" : ""}">{{ $t("${field.name}") }}</label>`,
            `<IDatePickerV2`,
            `  v-model="form.${field.name}"`,
            `  :range="false"`,
            `  :date-only="true"`,
            `/>`,
            `<div v-if="${errorRef}.$error" class="invalid-feedback d-block">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</div>`,
        ].join("\n");
    }
    if (field.componentKey === "image_uploader") {
        return [
            `<label class="${required ? "required" : ""}">{{ $t("${field.name}") }}</label>`,
            `<ImageUploaderV2 v-model="form.${field.name}" />`,
            `<div v-if="${errorRef}.$error" class="invalid-feedback d-block">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</div>`,
        ].join("\n");
    }
    if (field.componentKey === "gallery_uploader") {
        return [
            `<label class="${required ? "required" : ""}">{{ $t("${field.name}") }}</label>`,
            `<GalleryUploaderR2 v-model:images="form.${field.name}" :label="$t('${field.name}')" />`,
            `<div v-if="${errorRef}.$error" class="invalid-feedback d-block">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</div>`,
        ].join("\n");
    }
    if (field.componentKey === "file_uploader") {
        return [
            `<FileUploader v-model="form.${field.name}" :label="$t('${field.name}')" />`,
            `<div v-if="${errorRef}.$error" class="invalid-feedback d-block">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</div>`,
        ].join("\n");
    }
    if (field.componentKey === "checkbox") {
        return [
            `<CheckBox v-model="form.${field.name}" :label="$t('${field.name}')" />`,
            `<div v-if="${errorRef}.$error" class="invalid-feedback d-block">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</div>`,
        ].join("\n");
    }
    if (field.componentKey === "html_textarea") {
        return [
            `<label class="${required ? "required" : ""}">{{ $t("${field.name}") }}</label>`,
            `<textarea`,
            `  class="form-control"`,
            `  :placeholder="$t('${field.name}')"`,
            `  v-model="form.${field.name}"`,
            `  :class="{ 'is-invalid': ${errorRef}.$error }"`,
            `  @change="${errorRef}.$touch"`,
            `></textarea>`,
            `<span class="invalid-feedback" v-if="${errorRef}.$error">`,
            `  {{ ${errorRef}.$errors[0]?.$message }}`,
            `</span>`,
        ].join("\n");
    }
    return [
        `<label class="${required ? "required" : ""}">{{ $t("${field.name}") }}</label>`,
        `<input`,
        `  type="${htmlInputType}"`,
        `  class="form-control"`,
        `  :placeholder="$t('${field.name}')"`,
        `  v-model="form.${field.name}"`,
        `  :class="{ 'is-invalid': ${errorRef}.$error }"`,
        `  @change="${errorRef}.$touch"`,
        `/>`,
        `<span class="invalid-feedback" v-if="${errorRef}.$error">`,
        `  {{ ${errorRef}.$errors[0]?.$message }}`,
        `</span>`,
    ].join("\n");
};
const fieldColumnClass = (field) => {
    if (field.componentKey === "textarea_input" ||
        field.componentKey === "html_textarea" ||
        field.componentKey === "gallery_uploader" ||
        field.componentKey === "file_uploader") {
        return "col-12";
    }
    return "col-md-6";
};
const buildFieldRows = (fields) => fields
    .map((field) => [
    `<div class="${fieldColumnClass(field)}">`,
    `  <div class="form-group mb-3">`,
    indentBlock(renderFieldTemplate(field), 4),
    `  </div>`,
    `</div>`,
].join("\n"))
    .join("\n");
const buildModelFile = (ctx, fields) => {
    const lines = [
        `export interface ${ctx.modulePascalName}Form {`,
        `  id: number | null;`,
    ];
    for (const field of fields) {
        lines.push(`  ${field.name}: ${field.typeOption.tsType};`);
    }
    lines.push(`  created_at?: string;`);
    lines.push(`  updated_at?: string;`);
    lines.push(`}`);
    return `${lines.join("\n")}\n`;
};
const buildDtoFile = (ctx) => `import type { Pagination } from "../../../constants/IForm";
import type { ${ctx.modulePascalName}Form } from "./${ctx.moduleSlug}.model";

export interface ${ctx.modulePascalName}ListResponse {
  data: ${ctx.modulePascalName}Form[];
  pagination: Pagination;
}

export type Create${ctx.modulePascalName}DTO = Omit<
  ${ctx.modulePascalName}Form,
  "id" | "created_at" | "updated_at"
>;

export type Update${ctx.modulePascalName}DTO = Omit<
  ${ctx.modulePascalName}Form,
  "created_at" | "updated_at"
> & {
  id: number;
};
`;
const buildValidationFile = (ctx, fields) => {
    const validationFields = fields.filter((field) => field.validators.length > 0);
    const validatorImports = uniqueByName(validationFields.flatMap((field) => field.validators))
        .map((validator) => validator.name)
        .sort();
    const importLine = validatorImports.length
        ? `import { ${validatorImports.join(", ")} } from "@vuelidate/validators";\n\n`
        : "";
    if (validationFields.length === 0) {
        return `${importLine}export const ${ctx.moduleCamelName}Rules = () => ({})\n`;
    }
    const fieldBlocks = validationFields
        .map((field) => {
        const ruleLines = field.validators.map((validator) => {
            if (validator.name === "maxLength" || validator.name === "minLength") {
                return `      ${validator.name}: ${validator.name}(${validator.arg}),`;
            }
            return `      ${validator.name},`;
        });
        ruleLines.push(`      $autoDirty: true,`);
        return [
            `  ${field.name}: {`,
            ...ruleLines,
            `  },`,
        ].join("\n");
    })
        .join("\n");
    return `${importLine}export const ${ctx.moduleCamelName}Rules = () => ({\n${fieldBlocks}\n});\n`;
};
const buildConfigFile = (fields) => {
    const tableFields = fields.filter((field) => field.table);
    const headerLines = [
        `  { label: "action", key: "action", sort: false },`,
        ...tableFields.map((field) => `  { label: "${field.name}", key: "${field.name}", sort: ${!field.typeOption.key.includes("Array")} },`),
    ];
    const configLines = fields.map((field) => {
        const validators = field.validators.map((validator) => validator.arg ? `${validator.name}:${validator.arg}` : validator.name);
        return [
            `  {`,
            `    key: "${field.name}",`,
            `    label: "${field.name}",`,
            `    component: "${COMPONENT_LABELS[field.componentKey]}",`,
            `    modelType: "${field.typeOption.tsType}",`,
            `    defaultValue: '${field.typeOption.defaultValue.replace(/'/g, "\\'")}',`,
            `    table: ${field.table},`,
            `    validators: [${validators.map((validator) => `"${validator}"`).join(", ")}],`,
            `  },`,
        ].join("\n");
    });
    return `import type { TableHeader } from "../../../constants/IForm";

export const tableHeader: TableHeader[] = [
${headerLines.join("\n")}
];

export const formFieldConfigs = [
${configLines.join("\n")}
] as const;
`;
};
const buildServiceFile = (ctx, hasStatusField) => {
    const statusMethod = hasStatusField
        ? `
  async updateStatus(id: number, status: number) {
    return await ifetch.put(API + "/" + id + "/status", { status });
  },`
        : "";
    return `import type { Input } from "../../../constants/IForm";
import type {
  Create${ctx.modulePascalName}DTO,
  Update${ctx.modulePascalName}DTO,
} from "../model/${ctx.moduleSlug}.dto";

const API = "/${ctx.moduleRouteKey}";

export const ${ctx.moduleCamelName}Service = {
  async getList(input: Input) {
    return await ifetch.get(API, input);
  },

  async create(input: Create${ctx.modulePascalName}DTO) {
    return await ifetch.post(API, input);
  },

  async update(id: number, input: Update${ctx.modulePascalName}DTO) {
    return await ifetch.put(API + "/" + id, input);
  },

  async delete(id: number) {
    return await ifetch.delete(API + "/" + id);
  },

  async getById(id: number) {
    return await ifetch.get(API + "/" + id);
  },${statusMethod}
};
`;
};
const buildSelectOptionRefs = (fields, indent = 2) => fields
    .filter((field) => field.componentKey === "custom_select" ||
    field.componentKey === "custom_search_select")
    .map((field) => `${" ".repeat(indent)}const ${field.optionsRef} = ref<any[]>([]);`)
    .join("\n");
const buildSelectOptionReturns = (fields, indent = 4) => fields
    .filter((field) => field.componentKey === "custom_select" ||
    field.componentKey === "custom_search_select")
    .map((field) => `${" ".repeat(indent)}${field.optionsRef},`)
    .join("\n");
const buildDefaultFormFactory = (ctx, fields, indent = 2) => {
    const body = [
        `${" ".repeat(indent)}const createDefaultForm = (): ${ctx.modulePascalName}Form => ({`,
        `${" ".repeat(indent + 2)}id: null,`,
        ...fields.map((field) => `${" ".repeat(indent + 2)}${field.name}: ${field.typeOption.defaultValue},`),
        `${" ".repeat(indent + 2)}created_at: undefined,`,
        `${" ".repeat(indent + 2)}updated_at: undefined,`,
        `${" ".repeat(indent)}});`,
    ];
    return body.join("\n");
};
const buildListVmFile = (ctx, fields, routePath) => {
    const hasStatusField = fields.some((field) => field.name === "status");
    const imports = [
        `import { ${ctx.moduleCamelName}Service } from "../service/${ctx.moduleSlug}.service";`,
        `import { paginationConst } from "../../../constants/IForm";`,
        `import type { ${ctx.modulePascalName}ListResponse } from "../model/${ctx.moduleSlug}.dto";`,
        `import { tableHeader } from "../model/${ctx.moduleSlug}.config";`,
        ctx.createModal ? `import { appConst } from "../../../constants/app";` : null,
        `import Swal from "sweetalert2";`,
    ]
        .filter(Boolean)
        .join("\n");
    const addAction = ctx.createModal
        ? `  const openAddModal = () => {
    actionType.value = appConst.modalAction.create;
    modal.value?.showModal();
  };`
        : `  const openAddPage = () => {
    navigateTo("${routePath}/form");
  };`;
    const editAction = ctx.createModal
        ? `  const editItem = (row: any) => {
    actionType.value = appConst.modalAction.update;
    modal.value?.showModal(row.id, row);
  };`
        : `  const editItem = (row: any) => {
    navigateTo({
      path: "${routePath}/form",
      query: { id: row.id },
    });
  };`;
    const modalState = ctx.createModal
        ? `  const modal = ref<any>(null);
  const actionType = ref("");
`
        : "";
    const closeModal = ctx.createModal
        ? `
  const closeModal = async (refresh: boolean) => {
    if (refresh) {
      await getData();
    }
  };`
        : "";
    const statusHandler = hasStatusField
        ? `
  const handleStatusChange = async (value: any, row: any) => {
    await ${ctx.moduleCamelName}Service.updateStatus(row.id, value);
    await getData();
  };`
        : "";
    const returnItems = [
        `    lists,`,
        `    formHeader,`,
        `    pagination,`,
        ctx.createModal ? `    modal,` : null,
        ctx.createModal ? `    actionType,` : null,
        `    tableHeader,`,
        `    getData,`,
        `    editItem,`,
        `    deleteItem,`,
        ctx.createModal ? `    openAddModal,` : `    openAddPage,`,
        ctx.createModal ? `    closeModal,` : null,
        hasStatusField ? `    handleStatusChange,` : null,
    ]
        .filter(Boolean)
        .join("\n");
    return `${imports}

export const use${ctx.modulePascalName}ListVM = () => {
  const lists = ref<any[]>([]);
  const formHeader = ref<any>(null);
  const pagination = ref(paginationConst);
${modalState}  const getData = async (page?: number) => {
    const input = useInput(formHeader, pagination);

    if (page) {
      input.value.page = page;
    }

    const data: ${ctx.modulePascalName}ListResponse = await ${ctx.moduleCamelName}Service.getList(
      input.value,
    );
    lists.value = data.data;
    pagination.value = data.pagination;
  };

${editAction}

  const deleteItem = async (id: number) => {
    const { $i18n }: any = useNuxtApp();

    swal({
      title: $i18n.t("are_you_sure"),
      text: $i18n.t("cannot_revert_this"),
      icon: "question",
      showCancelButton: true,
      confirmButtonText: $i18n.t("ok"),
      cancelButtonText: $i18n.t("cancel"),
      reverseButtons: true,
      showLoaderOnConfirm: true,
      preConfirm: async () => {
        await ${ctx.moduleCamelName}Service.delete(id);
        iAlert().success();
        await getData();
      },
      allowOutsideClick: () => !Swal.isLoading(),
    });
  };

${addAction}${closeModal}${statusHandler}

  return {
${returnItems}
  };
};
`;
};
const buildListViewFile = (ctx, fields) => {
    const hasStatusField = fields.some((field) => field.name === "status" && field.table);
    const addActionMethod = ctx.createModal ? "openAddModal" : "openAddPage";
    const statusSlot = hasStatusField
        ? `
      <template #status="{ status, row }: any">
        <StatusToggle
          :status="status"
          :row="row"
          @on-status-change="vm.handleStatusChange($event, row)"
        />
      </template>`
        : "";
    const modalBlock = ctx.createModal
        ? `
    <${ctx.modulePascalName}Modal
      :ref="vm.modal"
      :actionType="vm.actionType.value"
      @closeModal="(refresh: boolean) => vm.closeModal(refresh)"
    />`
        : "";
    const imports = [
        `import { use${ctx.modulePascalName}ListVM } from "../viewmodel/${ctx.moduleCamelName}List.vm";`,
        ctx.createModal ? `import ${ctx.modulePascalName}Modal from "./${ctx.moduleSlug}.modal.vue";` : null,
    ]
        .filter(Boolean)
        .join("\n");
    return `<template>
  <div>
    <IFormHeader
      title="${ctx.moduleRouteKey}"
      :sortColumn="vm.tableHeader"
      :ref="vm.formHeader"
      @reloadData="vm.getData()"
      @addClick="vm.${addActionMethod}()"
    />

    <IFormTable
      :tableHeader="vm.tableHeader"
      :tableData="vm.lists.value"
      :pagination="vm.pagination.value"
      @paginationChange="(page: number) => vm.getData(page)"
    >
      <template #action="row: any">
        <IDropdown>
          <IDropdownOption
            label="edit"
            icon="material-symbols:edit-square-outline"
            @click="vm.editItem(row)"
          />
          <IDropdownOption
            label="delete"
            icon="mdi:trash-can-outline"
            @click="vm.deleteItem(row.id)"
          />
        </IDropdown>
      </template>${statusSlot}
    </IFormTable>${modalBlock}
  </div>
</template>

<script setup lang="ts">
${imports}

const vm = use${ctx.modulePascalName}ListVM();

onMounted(() => {
  vm.getData();
});
</script>
`;
};
const buildModalVmFile = (ctx, fields) => {
    const optionRefs = buildSelectOptionRefs(fields, 2);
    const optionReturns = buildSelectOptionReturns(fields, 4);
    return `import useVuelidate from "@vuelidate/core";
import { appConst } from "../../../constants/app";
import type {
  Create${ctx.modulePascalName}DTO,
  Update${ctx.modulePascalName}DTO,
} from "../model/${ctx.moduleSlug}.dto";
import type { ${ctx.modulePascalName}Form } from "../model/${ctx.moduleSlug}.model";
import { ${ctx.moduleCamelName}Rules } from "../model/${ctx.moduleSlug}.validation";
import { ${ctx.moduleCamelName}Service } from "../service/${ctx.moduleSlug}.service";

export const use${ctx.modulePascalName}ModalVM = (
  emit: (event: string, ...args: any[]) => void,
) => {
${buildDefaultFormFactory(ctx, fields)}
  const form = reactive<${ctx.modulePascalName}Form>(createDefaultForm());
  const rules = computed(() => ${ctx.moduleCamelName}Rules());
  const v$: any = useVuelidate(rules, form);
  const modalInstance = ref<any>(null);
${optionRefs ? `${optionRefs}\n` : ""}  const initModal = () => {
    const bootstrap: any = useNuxtApp().$bootstrap;
    modalInstance.value = new bootstrap.Modal("#modal");
  };

  const setDefaultForm = () => {
    Object.assign(form, createDefaultForm());
    v$.value.$reset();
  };

  const getById = async (id: number) => {
    return await ${ctx.moduleCamelName}Service.getById(id);
  };

  const prepareForm = async (editId: number | null = null) => {
    if (!editId) {
      setDefaultForm();
      return;
    }

    const data: any = await getById(editId);
    Object.assign(form, data?.data ?? data);
  };

  const showModal = async (editId: number | null = null) => {
    await prepareForm(editId);
    modalInstance.value?.show();
  };

  const closeModal = (isRefresh = false) => {
    setDefaultForm();
    modalInstance.value?.hide();
    emit("closeModal", isRefresh);
  };

  const createItem = async (input: Create${ctx.modulePascalName}DTO) => {
    await ${ctx.moduleCamelName}Service.create(input);
  };

  const updateItem = async (input: Update${ctx.modulePascalName}DTO) => {
    await ${ctx.moduleCamelName}Service.update(input.id, input);
  };

  const save = async (actionType: string, isNew = false) => {
    const valid = await v$.value.$validate();

    if (!valid) {
      iAlert().error();
      return;
    }

    if (actionType === appConst.modalAction.update) {
      await updateItem(form as Update${ctx.modulePascalName}DTO);
    } else {
      await createItem(form as Create${ctx.modulePascalName}DTO);
    }

    iAlert().success();

    if (isNew && actionType !== appConst.modalAction.update) {
      setDefaultForm();
      emit("closeModal", true);
      return;
    }

    closeModal(true);
  };

  return {
    form,
    v$,
    initModal,
    showModal,
    closeModal,
    setDefaultForm,
    save,
${optionReturns ? `${optionReturns}\n` : ""}  };
};
`;
};
const buildModalViewFile = (ctx, fields) => {
    const fieldRows = buildFieldRows(fields);
    const optionRefs = fields
        .filter((field) => field.componentKey === "custom_select" ||
        field.componentKey === "custom_search_select")
        .map((field) => field.optionsRef);
    const destructuredItems = [
        "form",
        "v$",
        "initModal",
        "showModal",
        "closeModal",
        "save",
        ...optionRefs,
    ];
    return `<template>
  <div class="modal fade" id="modal">
    <div class="modal-dialog modal-xl">
      <div class="modal-content">
        <div class="modal-header">
          <h4 class="modal-title">{{ $t("${ctx.moduleRouteKey}") }}</h4>
          <button class="btn-close" type="button" @click="closeModal()"></button>
        </div>

        <div class="modal-body">
          <form class="theme-form">
            <div class="row">
${indentBlock(fieldRows, 14)}
            </div>
          </form>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" @click="closeModal()">
            {{ $t("close") }}
          </button>
          <button
            v-if="props.actionType !== appConst.modalAction.update"
            type="button"
            class="btn btn-primary"
            @click="save(props.actionType, true)"
          >
            {{ $t("save_new") }}
          </button>
          <button type="button" class="btn btn-primary" @click="save(props.actionType)">
            {{ $t("save") }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { appConst } from "../../../constants/app";
import { use${ctx.modulePascalName}ModalVM } from "../viewmodel/${ctx.moduleCamelName}Modal.vm";

const props = defineProps({
  actionType: {
    type: String,
    default: appConst.modalAction.create,
  },
});

const emit: any = defineEmits(["closeModal"]);
const vm = use${ctx.modulePascalName}ModalVM(emit);
const { ${destructuredItems.join(", ")} } = vm;

onMounted(() => {
  initModal();
});

defineExpose({ showModal });
</script>
`;
};
const buildFormVmFile = (ctx, fields, routePath) => {
    const optionRefs = buildSelectOptionRefs(fields, 2);
    const optionReturns = buildSelectOptionReturns(fields, 4);
    return `import useVuelidate from "@vuelidate/core";
import { appConst } from "../../../constants/app";
import type {
  Create${ctx.modulePascalName}DTO,
  Update${ctx.modulePascalName}DTO,
} from "../model/${ctx.moduleSlug}.dto";
import type { ${ctx.modulePascalName}Form } from "../model/${ctx.moduleSlug}.model";
import { ${ctx.moduleCamelName}Rules } from "../model/${ctx.moduleSlug}.validation";
import { ${ctx.moduleCamelName}Service } from "../service/${ctx.moduleSlug}.service";

export const use${ctx.modulePascalName}FormVM = () => {
${buildDefaultFormFactory(ctx, fields)}
  const form = reactive<${ctx.modulePascalName}Form>(createDefaultForm());
  const rules = computed(() => ${ctx.moduleCamelName}Rules());
  const v$: any = useVuelidate(rules, form);
  const route = useRoute();
${optionRefs ? `${optionRefs}\n` : ""}  const setDefaultForm = () => {
    Object.assign(form, createDefaultForm());
    v$.value.$reset();
  };

  const getById = async (id: number) => {
    return await ${ctx.moduleCamelName}Service.getById(id);
  };

  const initForm = async () => {
    const editId = Number(route.query.id);

    if (!editId) {
      setDefaultForm();
      return;
    }

    const data: any = await getById(editId);
    Object.assign(form, data?.data ?? data);
  };

  const createItem = async (input: Create${ctx.modulePascalName}DTO) => {
    await ${ctx.moduleCamelName}Service.create(input);
  };

  const updateItem = async (input: Update${ctx.modulePascalName}DTO) => {
    await ${ctx.moduleCamelName}Service.update(input.id, input);
  };

  const close = () => {
    navigateTo("${routePath}");
  };

  const save = async (actionType: string, shouldClose = true) => {
    const valid = await v$.value.$validate();

    if (!valid) {
      iAlert().error();
      return;
    }

    if (actionType === appConst.formAction.update) {
      await updateItem(form as Update${ctx.modulePascalName}DTO);
      iAlert().success();
      close();
      return;
    }

    await createItem(form as Create${ctx.modulePascalName}DTO);
    iAlert().success();

    if (shouldClose) {
      close();
      return;
    }

    setDefaultForm();
  };

  return {
    form,
    v$,
    initForm,
    setDefaultForm,
    save,
    close,
${optionReturns ? `${optionReturns}\n` : ""}  };
};
`;
};
const buildFormViewFile = (ctx, fields) => {
    const fieldRows = buildFieldRows(fields);
    const optionRefs = fields
        .filter((field) => field.componentKey === "custom_select" ||
        field.componentKey === "custom_search_select")
        .map((field) => field.optionsRef);
    const destructuredItems = ["form", "v$", ...optionRefs];
    return `<template>
  <div class="wrapper-card" style="padding-top: 20px;">
    <CardContent
      :title="$t('${ctx.moduleRouteKey}')"
      :dividerHeader="true"
      :dividerFooter="true"
      :shadow="'medium'"
      :borderRadius="'1rem'"
      :scrollableBody="true"
      height="88vh"
      width="100%"
    >
      <template #default>
        <div class="row">
${indentBlock(fieldRows, 10)}
        </div>
      </template>

      <template #header-actions>
        <div></div>
        <div class="d-flex justify-content-end gap-2">
          <button class="btn btn-secondary" @click="vm.close()">
            {{ $t("close") }}
          </button>
          <button
            v-if="actionType !== appConst.formAction.update"
            class="btn btn-primary"
            @click="vm.save(actionType, false)"
          >
            {{ $t("save_new") }}
          </button>
          <button class="btn btn-primary" @click="vm.save(actionType, true)">
            {{ $t("save") }}
          </button>
        </div>
      </template>
    </CardContent>
  </div>
</template>

<script setup lang="ts">
import { appConst } from "../../../constants/app";
import { use${ctx.modulePascalName}FormVM } from "../viewmodel/${ctx.moduleCamelName}Form.vm";

const vm = use${ctx.modulePascalName}FormVM();
const { ${destructuredItems.join(", ")} } = vm;
const route = useRoute();

const actionType = computed(() =>
  route.query.id ? appConst.formAction.update : appConst.formAction.create,
);

onMounted(() => {
  vm.initForm();
});
</script>
`;
};
const buildPageIndexFile = (ctx, pageDir, listViewFile) => {
    const viewImport = toImportPath(pageDir, listViewFile);
    const moduleKeyImport = toImportPath(pageDir, path.join(ctx.rootDir, "app", "constants", "moduleKey.ts"));
    return `<template>
  <${ctx.modulePascalName}Page />
</template>

<script setup lang="ts">
import ${ctx.modulePascalName}Page from "${viewImport}";
import { moduleKey } from "${moduleKeyImport}";

definePageMeta({
  middleware: "alc",
  moduleKey: moduleKey.${ctx.moduleConstKey},
});
</script>
`;
};
const buildPageFormFile = (ctx, pageDir, formViewFile) => {
    const viewImport = toImportPath(pageDir, formViewFile);
    const moduleKeyImport = toImportPath(pageDir, path.join(ctx.rootDir, "app", "constants", "moduleKey.ts"));
    return `<template>
  <${ctx.modulePascalName}FormPage />
</template>

<script setup lang="ts">
import ${ctx.modulePascalName}FormPage from "${viewImport}";
import { moduleKey } from "${moduleKeyImport}";

definePageMeta({
  middleware: "alc",
  moduleKey: moduleKey.${ctx.moduleConstKey},
});
</script>
`;
};
const registerModuleKey = (moduleKeyFile, constantKey, constantValue) => {
    const current = fs.readFileSync(moduleKeyFile, "utf8");
    if (current.includes(`${constantKey}:`) || current.includes(`"${constantValue}"`)) {
        console.log(`skipped exists: app/constants/moduleKey.ts`);
        return false;
    }
    const next = current.replace(/} as const;/, `  ${constantKey}: "${constantValue}",\n} as const;`);
    fs.writeFileSync(moduleKeyFile, next);
    console.log(`updated: app/constants/moduleKey.ts`);
    return true;
};
const registerMenuEntry = (ctx, menuFile, routeKey, routePath, childValue, iconName) => {
    const menuData = readJson(menuFile);
    const items = Array.isArray(menuData.data) ? menuData.data : [];
    const routeExists = items.some((item) => {
        if (item.path === routePath)
            return true;
        if (Array.isArray(item.children)) {
            return item.children.some((child) => child.path === routePath);
        }
        return false;
    });
    if (routeExists) {
        console.log(`skipped exists: app/constants/menu.json`);
        return false;
    }
    if (!childValue) {
        items.push({
            path: routePath,
            title: routeKey,
            key: routeKey,
            icon: iconName,
            iconf: iconName,
            type: "link",
        });
    }
    else {
        const foundGroup = findMenuGroup(items, childValue);
        if (foundGroup) {
            foundGroup.item.children.push({
                path: routePath,
                title: routeKey,
                key: routeKey,
                type: "link",
            });
        }
        else {
            const fallbackGroupTitle = toSnakeCase(childValue);
            items.push({
                title: fallbackGroupTitle,
                icon: guessIcon(ctx, fallbackGroupTitle),
                iconf: guessIcon(ctx, fallbackGroupTitle),
                type: "sub",
                children: [
                    {
                        path: routePath,
                        title: routeKey,
                        key: routeKey,
                        type: "link",
                    },
                ],
            });
        }
    }
    menuData.data = items;
    fs.writeFileSync(menuFile, `${JSON.stringify(menuData, null, 2)}\n`);
    console.log(`updated: app/constants/menu.json`);
    return true;
};
const buildScaffoldFiles = (ctx, fields, routePath, pageDir) => {
    const moduleDir = path.join(ctx.rootDir, "app", "modules", ctx.moduleSlug);
    const listViewFile = path.join(moduleDir, "view", `${ctx.moduleSlug}.vue`);
    const modalViewFile = path.join(moduleDir, "view", `${ctx.moduleSlug}.modal.vue`);
    const formViewFile = path.join(moduleDir, "view", `${ctx.moduleSlug}.form.vue`);
    const files = [
        {
            filePath: path.join(moduleDir, "model", `${ctx.moduleSlug}.model.ts`),
            content: buildModelFile(ctx, fields),
        },
        {
            filePath: path.join(moduleDir, "model", `${ctx.moduleSlug}.dto.ts`),
            content: buildDtoFile(ctx),
        },
        {
            filePath: path.join(moduleDir, "model", `${ctx.moduleSlug}.validation.ts`),
            content: buildValidationFile(ctx, fields),
        },
        {
            filePath: path.join(moduleDir, "model", `${ctx.moduleSlug}.config.ts`),
            content: buildConfigFile(fields),
        },
        {
            filePath: path.join(moduleDir, "service", `${ctx.moduleSlug}.service.ts`),
            content: buildServiceFile(ctx, fields.some((field) => field.name === "status")),
        },
        {
            filePath: path.join(moduleDir, "viewmodel", `${ctx.moduleCamelName}List.vm.ts`),
            content: buildListVmFile(ctx, fields, routePath),
        },
        {
            filePath: listViewFile,
            content: buildListViewFile(ctx, fields),
        },
        {
            filePath: path.join(pageDir, "index.vue"),
            content: buildPageIndexFile(ctx, pageDir, listViewFile),
        },
    ];
    if (ctx.createModal) {
        files.push({
            filePath: path.join(moduleDir, "viewmodel", `${ctx.moduleCamelName}Modal.vm.ts`),
            content: buildModalVmFile(ctx, fields),
        }, {
            filePath: modalViewFile,
            content: buildModalViewFile(ctx, fields),
        });
    }
    if (ctx.createForm) {
        files.push({
            filePath: path.join(moduleDir, "viewmodel", `${ctx.moduleCamelName}Form.vm.ts`),
            content: buildFormVmFile(ctx, fields, routePath),
        }, {
            filePath: formViewFile,
            content: buildFormViewFile(ctx, fields),
        }, {
            filePath: path.join(pageDir, "form.vue"),
            content: buildPageFormFile(ctx, pageDir, formViewFile),
        });
    }
    return files;
};
const normalizeFields = (input) => {
    const fields = input.fields
        .map((field) => {
        const fieldName = toSnakeCase(field.name);
        if (!fieldName || ["id", "created_at", "updated_at"].includes(fieldName)) {
            return null;
        }
        const typeOption = TYPE_OPTIONS.find((item) => item.key === field.type) ?? TYPE_OPTIONS[0];
        const componentOption = COMPONENT_OPTIONS.find((item) => item.key === field.component) ??
            COMPONENT_OPTIONS[0];
        const compatibleType = getCompatibleType(typeOption, componentOption.key);
        return {
            name: fieldName,
            label: humanizeKey(fieldName),
            camelName: toCamelCase(fieldName),
            pascalName: toPascalCase(fieldName),
            optionsRef: `${toCamelCase(fieldName)}Options`,
            typeOption: compatibleType,
            validators: uniqueByName(parseValidators(field.validators || "")),
            componentKey: componentOption.key,
            componentLabel: componentOption.label,
            table: Boolean(field.table),
        };
    })
        .filter(Boolean);
    const unique = new Map();
    for (const field of fields) {
        if (!unique.has(field.name)) {
            unique.set(field.name, field);
        }
    }
    return Array.from(unique.values());
};
async function createModuleScaffold(rootDir, input) {
    if (!input.moduleName?.trim()) {
        throw new Error("Module name is required.");
    }
    const fields = normalizeFields(input);
    if (!fields.length) {
        throw new Error("Please add at least one valid field.");
    }
    const ctx = {
        rootDir,
        moduleSlug: toKebabCase(input.moduleName),
        moduleRouteKey: toSnakeCase(input.moduleName),
        moduleConstKey: toConstCase(input.moduleName),
        moduleCamelName: toCamelCase(input.moduleName),
        modulePascalName: toPascalCase(input.moduleName),
        createForm: input.mode === "form" || input.mode === "both",
        createModal: input.mode === "modal" || input.mode === "both",
        iconArg: input.icon,
    };
    const menuFile = path.join(rootDir, "app", "constants", "menu.json");
    const moduleKeyFile = path.join(rootDir, "app", "constants", "moduleKey.ts");
    if (!fs.existsSync(menuFile) || !fs.existsSync(moduleKeyFile)) {
        throw new Error("Could not find app/constants/menu.json or app/constants/moduleKey.ts in the selected Nuxt admin project.");
    }
    const menuData = readJson(menuFile);
    const childArg = input.child?.trim() || "";
    const existingMenuGroup = childArg
        ? findMenuGroup(Array.isArray(menuData.data) ? menuData.data : [], childArg)
        : null;
    const parentSegment = childArg
        ? existingMenuGroup?.pathSegment || toSnakeCase(childArg)
        : null;
    const routePath = parentSegment
        ? `/${parentSegment}/${ctx.moduleRouteKey}`
        : `/${ctx.moduleRouteKey}`;
    const pageDir = parentSegment
        ? path.join(rootDir, "app", "pages", parentSegment, ctx.moduleRouteKey)
        : path.join(rootDir, "app", "pages", ctx.moduleRouteKey);
    const files = buildScaffoldFiles(ctx, fields, routePath, pageDir);
    const menuIcon = guessIcon(ctx, ctx.moduleRouteKey, parentSegment);
    for (const file of files) {
        writeFileIfMissing(rootDir, file.filePath, file.content);
    }
    registerModuleKey(moduleKeyFile, ctx.moduleConstKey, ctx.moduleRouteKey);
    registerMenuEntry(ctx, menuFile, ctx.moduleRouteKey, routePath, parentSegment, menuIcon);
    return {
        moduleSlug: ctx.moduleSlug,
        routePath,
        files: files.length,
    };
}
//# sourceMappingURL=admin.js.map