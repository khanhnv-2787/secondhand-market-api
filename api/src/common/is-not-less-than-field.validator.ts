import { registerDecorator, ValidationOptions } from 'class-validator';

export function IsNotLessThanField(field: string, options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isNotLessThanField',
      target: target.constructor,
      propertyName,
      constraints: [field],
      options: {
        message: `$property must not be less than ${field}`,
        ...options,
      },
      validator: {
        validate(value: unknown, args) {
          const source = args?.object as Record<string, unknown> | undefined;
          const other = source?.[field];
          if (typeof value !== 'number' || typeof other !== 'number') {
            return true;
          }
          return value >= other;
        },
      },
    });
}
