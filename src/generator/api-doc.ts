import * as fs from "fs";
import * as path from "path";
import { syncPrismaFields } from "./core";

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

type ApiDocOptions = {
  moduleName: string;
  tableName?: string;
  outputDir: string;
  methods: HttpMethod[];
  routePrefix: string;
};

type PrismaUiField = {
  name: string;
  type: string;
  optional?: boolean;
  list?: boolean;
  id?: boolean;
  default?: boolean;
};

const AUTO_FIELDS = new Set(["id", "created_at", "updated_at", "createdAt", "updatedAt", "deleted_at", "deletedAt"]);

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function toTitle(value: string) {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1))
    .join(" ");
}

function mapType(type: string, isList?: boolean) {
  const base = (() => {
    switch (type) {
      case "Int":
      case "BigInt":
      case "Float":
      case "Decimal":
        return "number";
      case "Boolean":
        return "boolean";
      case "DateTime":
        return "string(date-time)";
      case "Json":
        return "object";
      default:
        return "string";
    }
  })();

  return isList ? `${base}[]` : base;
}

function sampleValue(field: PrismaUiField): any {
  if (field.list) return [];

  const name = field.name.toLowerCase();
  if (name.includes("email")) return "user@example.com";
  if (name.includes("phone")) return "012345678";
  if (name.includes("image") || name.includes("photo") || name.includes("avatar")) return "data:image/webp;base64,...";
  if (name.includes("date") || field.type === "DateTime") return new Date().toISOString();

  switch (field.type) {
    case "Int":
    case "BigInt":
    case "Float":
    case "Decimal":
      return 1;
    case "Boolean":
      return true;
    case "Json":
      return {};
    default:
      return `Sample ${toTitle(field.name)}`;
  }
}

function isRequired(field: PrismaUiField) {
  return !field.optional && !field.default && !field.id && !AUTO_FIELDS.has(field.name);
}

function bodyFields(fields: PrismaUiField[]) {
  return fields.filter((field) => !AUTO_FIELDS.has(field.name));
}

function exampleBody(fields: PrismaUiField[]) {
  return bodyFields(fields).reduce<Record<string, any>>((acc, field) => {
    acc[field.name] = sampleValue(field);
    return acc;
  }, {});
}

function buildUrl(routePrefix: string, method: HttpMethod) {
  if (method === "GET") return `{{base_url}}/${routePrefix}`;
  if (method === "POST") return `{{base_url}}/${routePrefix}`;
  if (method === "PUT") return `{{base_url}}/${routePrefix}/{{id}}`;
  return `{{base_url}}/${routePrefix}/{{id}}`;
}

function buildPath(routePrefix: string, method: HttpMethod) {
  const parts = routePrefix.split("/").filter(Boolean);
  if (method === "PUT" || method === "DELETE") return [...parts, "{{id}}"];
  return parts;
}

function buildRequestItem(moduleTitle: string, routePrefix: string, method: HttpMethod, fields: PrismaUiField[]) {
  const request: any = {
    method,
    header: [
      { key: "Authorization", value: "Bearer {{token}", type: "text", disabled: true },
    ],
    url: {
      raw: buildUrl(routePrefix, method),
      host: ["{{base_url}}"],
      path: buildPath(routePrefix, method),
    },
    description: `${method} endpoint for ${moduleTitle}.`,
  };

  if (method === "GET") {
    request.url.query = [
      { key: "page", value: "1", description: "Page number" },
      { key: "table_size", value: "10", description: "Items per page" },
      { key: "search", value: "", description: "Search keyword", disabled: true },
    ];
  }

  if (method === "POST" || method === "PUT") {
    request.header.push({ key: "Content-Type", value: "application/json", type: "text" });
    request.body = {
      mode: "raw",
      raw: JSON.stringify(exampleBody(fields), null, 2),
      options: { raw: { language: "json" } },
    };
  }

  return {
    name: `${method} ${moduleTitle}`,
    request,
    response: [],
  };
}

export function createPostmanCollectionFiles(rootDir: string, options: ApiDocOptions) {
  const fields = syncPrismaFields(rootDir, options.tableName || options.moduleName) as PrismaUiField[];
  const moduleTitle = toTitle(options.moduleName);
  ensureDir(options.outputDir);

  const collection = {
    info: {
      name: `${moduleTitle} API`,
      description: `Postman collection for ${moduleTitle} API. Import this file into Postman.`,
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: options.methods.map((method) => buildRequestItem(moduleTitle, options.routePrefix, method, fields)),
  };

  const environment = {
    name: `${moduleTitle} Local Environment`,
    values: [
      { key: "base_url", value: "http://localhost:3000", enabled: true },
      { key: "token", value: "", enabled: true },
      { key: "id", value: "1", enabled: true },
    ],
  };

  fs.writeFileSync(
    path.join(options.outputDir, `${options.moduleName}.postman_collection.json`),
    JSON.stringify(collection, null, 2),
  );

  fs.writeFileSync(
    path.join(options.outputDir, `${options.moduleName}.postman_environment.json`),
    JSON.stringify(environment, null, 2),
  );
}

function fieldsTable(fields: PrismaUiField[]) {
  const rows = bodyFields(fields).map((field) => {
    const required = isRequired(field) ? "✅ Yes" : "❌ No";
    const description = guessDescription(field);
    return `| ${field.name} | ${mapType(field.type, field.list)} | ${required} | ${description} |`;
  });

  if (!rows.length) return "No request body fields.";

  return [
    "| Field | Type | Required | Description |",
    "|---|---:|:---:|---|",
    ...rows,
  ].join("\n");
}

function guessDescription(field: PrismaUiField) {
  const name = field.name.toLowerCase();
  if (field.id) return "Unique identifier.";
  if (name.endsWith("_id")) return `Related ${field.name.replace(/_id$/, "")} ID.`;
  if (name.includes("image") || name.includes("photo")) return "Image value. Usually base64 or uploaded file key.";
  if (name.includes("status")) return "Status value.";
  if (name.includes("description")) return "Long description text.";
  if (name.includes("title") || name.includes("name")) return `${toTitle(field.name)} text.`;
  if (name.includes("date") || field.type === "DateTime") return "Date/time value.";
  return `${toTitle(field.name)} value.`;
}

function methodDoc(moduleTitle: string, routePrefix: string, method: HttpMethod, fields: PrismaUiField[]) {
  const route = method === "PUT" || method === "DELETE" ? `/${routePrefix}/{id}` : `/${routePrefix}`;
  const lines: string[] = [];

  lines.push(`## ${method} ${route}`);
  lines.push("");

  if (method === "GET") {
    lines.push(`Get ${moduleTitle} list.`);
    lines.push("");
    lines.push("### Query Parameters");
    lines.push("| Name | Type | Required | Description |");
    lines.push("|---|---:|:---:|---|");
    lines.push("| page | number | ❌ No | Page number. Default: 1 |");
    lines.push("| table_size | number | ❌ No | Items per page. Default: 10 |");
    lines.push("| search | string | ❌ No | Search keyword. |");
  }

  if (method === "POST") {
    lines.push(`Create a new ${moduleTitle}.`);
    lines.push("");
    lines.push("### Request Body");
    lines.push(fieldsTable(fields));
    lines.push("");
    lines.push("### Example Request Body");
    lines.push("```json");
    lines.push(JSON.stringify(exampleBody(fields), null, 2));
    lines.push("```");
  }

  if (method === "PUT") {
    lines.push(`Update an existing ${moduleTitle}.`);
    lines.push("");
    lines.push("### Path Parameters");
    lines.push("| Name | Type | Required | Description |");
    lines.push("|---|---:|:---:|---|");
    lines.push("| id | number | ✅ Yes | Record ID. |");
    lines.push("");
    lines.push("### Request Body");
    lines.push(fieldsTable(fields));
    lines.push("");
    lines.push("### Example Request Body");
    lines.push("```json");
    lines.push(JSON.stringify(exampleBody(fields), null, 2));
    lines.push("```");
  }

  if (method === "DELETE") {
    lines.push(`Delete an existing ${moduleTitle}.`);
    lines.push("");
    lines.push("### Path Parameters");
    lines.push("| Name | Type | Required | Description |");
    lines.push("|---|---:|:---:|---|");
    lines.push("| id | number | ✅ Yes | Record ID. |");
  }

  lines.push("");
  lines.push("### Headers");
  lines.push("| Name | Required | Example |");
  lines.push("|---|:---:|---|");
  lines.push("| Authorization | ✅ Yes | Bearer {token} |");
  if (method === "POST" || method === "PUT") {
    lines.push("| Content-Type | ✅ Yes | application/json |");
  }

  lines.push("");
  lines.push("### Example Response");
  lines.push("```json");
  lines.push(JSON.stringify(method === "GET" ? {
    data: [],
    pagination: {
      currentPage: 1,
      per_page: 10,
      total: 0,
      from: 0,
      to: 0,
      last_page: 0,
    },
  } : {
    success: true,
    data: { id: 1 },
  }, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("---");
  lines.push("");

  return lines.join("\n");
}

export function createHumanApiDocumentation(rootDir: string, options: ApiDocOptions) {
  const fields = syncPrismaFields(rootDir, options.tableName || options.moduleName) as PrismaUiField[];
  const moduleTitle = toTitle(options.moduleName);
  ensureDir(options.outputDir);

  const requiredFields = bodyFields(fields).filter(isRequired).map((field) => field.name);
  const optionalFields = bodyFields(fields).filter((field) => !isRequired(field)).map((field) => field.name);

  const content = [
    `# ${moduleTitle} API Documentation`,
    "",
    `Base URL: \`{{base_url}}\``,
    "",
    `Route Prefix: \`/${options.routePrefix}\``,
    "",
    "## Overview",
    "",
    `This document explains the ${moduleTitle} API endpoints, required fields, optional fields, headers, and example payloads.`,
    "",
    "## Field Summary",
    "",
    `Required fields: ${requiredFields.length ? requiredFields.map((f) => `\`${f}\``).join(", ") : "None"}`,
    "",
    `Optional fields: ${optionalFields.length ? optionalFields.map((f) => `\`${f}\``).join(", ") : "None"}`,
    "",
    "## All Body Fields",
    "",
    fieldsTable(fields),
    "",
    "---",
    "",
    ...options.methods.map((method) => methodDoc(moduleTitle, options.routePrefix, method, fields)),
  ].join("\n");

  fs.writeFileSync(path.join(options.outputDir, "API_DOCUMENTATION.md"), content);
}
