type UpdateFields<Fields> = {
  [Field in keyof Fields]-?: (value: Fields[Field]) => Fields[Field];
};

export function buildUpdate<Fields extends object>(
  input: Partial<Fields>,
  fields: UpdateFields<Fields>,
): Partial<Fields> {
  const update: Partial<Fields> = {};

  for (const field in fields) {
    if (!Object.hasOwn(fields, field) || !Object.hasOwn(input, field)) continue;

    const value = input[field];
    if (value !== undefined) update[field] = fields[field](value);
  }

  return update;
}
