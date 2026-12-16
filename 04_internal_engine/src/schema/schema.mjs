// Dependency-free validator for the JSON Schema subset used by
// 02_knowledge_base/assur-knowledge-base.schema.json:
// type, required, properties, items, $ref (#/$defs/...), enum, pattern,
// minLength, minItems, minProperties, minimum, maximum, exclusiveMinimum.
// Anything outside that subset is rejected loudly instead of ignored,
// so the schema can never silently claim a check it does not perform.
const supported = new Set([
  "$schema", "$id", "$defs", "$ref", "title", "description",
  "type", "required", "properties", "items", "enum", "pattern",
  "minLength", "minItems", "minProperties",
  "minimum", "maximum", "exclusiveMinimum",
]);

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

export function validateSchema(value, schema, root = schema, path = "$") {
  for (const key of Object.keys(schema))
    if (!supported.has(key)) throw new Error(`schema: unsupported keyword ${key} at ${path}`);
  if (schema.$ref) {
    const match = /^#\/\$defs\/([\w-]+)$/.exec(schema.$ref);
    if (!match || !root.$defs?.[match[1]])
      throw new Error(`schema: unresolvable $ref ${schema.$ref} at ${path}`);
    return validateSchema(value, root.$defs[match[1]], root, path);
  }
  const fail = (message) => {
    throw new Error(`schema: ${path} ${message}`);
  };
  if (schema.enum && !schema.enum.includes(value))
    fail(`must be one of ${schema.enum.join(", ")}`);
  if (schema.type && typeOf(value) !== schema.type)
    fail(`must be ${schema.type}, got ${typeOf(value)}`);
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength)
      fail(`shorter than ${schema.minLength} characters`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value))
      fail(`does not match /${schema.pattern}/`);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail("must be finite");
    if (schema.minimum !== undefined && value < schema.minimum)
      fail(`below minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum)
      fail(`above maximum ${schema.maximum}`);
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum)
      fail(`must exceed ${schema.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems)
      fail(`needs at least ${schema.minItems} items`);
    if (schema.items)
      value.forEach((item, i) => validateSchema(item, schema.items, root, `${path}[${i}]`));
  }
  if (typeOf(value) === "object") {
    if (schema.minProperties !== undefined && Object.keys(value).length < schema.minProperties)
      fail(`needs at least ${schema.minProperties} properties`);
    for (const key of schema.required ?? [])
      if (!Object.hasOwn(value, key)) fail(`missing required ${key}`);
    for (const [key, subschema] of Object.entries(schema.properties ?? {}))
      if (Object.hasOwn(value, key))
        validateSchema(value[key], subschema, root, `${path}.${key}`);
  }
  return true;
}
