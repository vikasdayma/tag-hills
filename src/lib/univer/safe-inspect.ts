/**
 * Safe inspection utilities for Univer Developer Inspector
 * Handles circular references, functions, Symbols, Maps, Sets, class instances, DOM nodes, etc.
 */

export interface ObjectInspectionResult {
  objectType: string;
  constructorName: string;
  ownProperties: string[];
  prototypeMethods: string[];
  propertyValues: Record<string, any>;
  isIterable: boolean;
  size?: number;
  rawJson: string;
}

/**
 * Safely serialize any JS object to a plain JSON-compatible object
 * without throwing TypeError: Converting circular structure to JSON
 */
export function safeSerialize(value: any, maxDepth = 4, currentDepth = 0, seen = new WeakSet()): any {
  if (value === null) return null;
  if (value === undefined) return '__UNDEFINED__';
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'bigint') {
    return `${value.toString()}n`;
  }
  if (typeof value === 'symbol') {
    return value.toString();
  }
  if (typeof value === 'function') {
    const fnName = value.name || 'anonymous';
    return `[Function: ${fnName}]`;
  }
  if (typeof value !== 'object') {
    return String(value);
  }

  // Handle Date & RegExp
  if (value instanceof Date) return value.toISOString();
  if (value instanceof RegExp) return value.toString();
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }

  // Handle DOM elements
  if (typeof Element !== 'undefined' && value instanceof Element) {
    return `[DOM Element: <${value.tagName.toLowerCase()}${value.id ? ` #${value.id}` : ''}>]`;
  }

  // Circular reference detection
  if (seen.has(value)) {
    return '[Circular Reference]';
  }
  seen.add(value);

  if (currentDepth >= maxDepth) {
    return Array.isArray(value) ? `[Array(${value.length})]` : `[Object: ${value.constructor?.name || 'Object'}]`;
  }

  // Handle Maps
  if (value instanceof Map) {
    const mapObj: Record<string, any> = {};
    let idx = 0;
    value.forEach((v, k) => {
      if (idx > 50) {
        mapObj['__TRUNCATED__'] = `... (${value.size - 50} more entries)`;
        return;
      }
      const keyStr = typeof k === 'object' ? `[Key: ${k?.constructor?.name || 'Object'}]` : String(k);
      mapObj[keyStr] = safeSerialize(v, maxDepth, currentDepth + 1, seen);
      idx++;
    });
    return { __type: 'Map', size: value.size, entries: mapObj };
  }

  // Handle Sets
  if (value instanceof Set) {
    const setArr: any[] = [];
    let idx = 0;
    value.forEach((item) => {
      if (idx > 50) {
        setArr.push(`... (${value.size - 50} more items)`);
        return;
      }
      setArr.push(safeSerialize(item, maxDepth, currentDepth + 1, seen));
      idx++;
    });
    return { __type: 'Set', size: value.size, values: setArr };
  }

  // Handle Arrays
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => safeSerialize(item, maxDepth, currentDepth + 1, seen));
  }

  // Handle standard objects & class instances
  const result: Record<string, any> = {};
  const keys = Object.keys(value);

  for (const key of keys) {
    try {
      result[key] = safeSerialize(value[key], maxDepth, currentDepth + 1, seen);
    } catch (err: any) {
      result[key] = `[Error accessing property: ${err?.message || 'unknown'}]`;
    }
  }

  return result;
}

/**
 * Deep inspection of any object structure, prototype chain, and own properties
 */
export function inspectObject(target: any): ObjectInspectionResult {
  if (target === null || target === undefined) {
    return {
      objectType: target === null ? 'null' : 'undefined',
      constructorName: target === null ? 'null' : 'undefined',
      ownProperties: [],
      prototypeMethods: [],
      propertyValues: {},
      isIterable: false,
      rawJson: JSON.stringify(target),
    };
  }

  const objectType = typeof target;
  const constructorName = target.constructor ? target.constructor.name : 'Unknown';
  const ownProperties = Object.getOwnPropertyNames(target);

  const protoMethods: string[] = [];
  try {
    let currentProto = Object.getPrototypeOf(target);
    while (currentProto && currentProto !== Object.prototype) {
      const names = Object.getOwnPropertyNames(currentProto);
      for (const name of names) {
        if (name !== 'constructor' && !protoMethods.includes(name)) {
          if (typeof (currentProto as any)[name] === 'function') {
            protoMethods.push(name);
          }
        }
      }
      currentProto = Object.getPrototypeOf(currentProto);
    }
  } catch (e) {
    // Ignore prototype access errors
  }

  const propValues: Record<string, any> = {};
  for (const prop of ownProperties) {
    try {
      const val = target[prop];
      if (typeof val === 'function') {
        propValues[prop] = `[Function: ${val.name || prop}]`;
      } else {
        propValues[prop] = safeSerialize(val, 2);
      }
    } catch (err: any) {
      propValues[prop] = `[Error: ${err.message}]`;
    }
  }

  const isIterable = typeof target[Symbol.iterator] === 'function';
  const size = target.size !== undefined ? target.size : Array.isArray(target) ? target.length : undefined;

  let rawJson = '';
  try {
    rawJson = JSON.stringify(safeSerialize(target, 3), null, 2);
  } catch (e: any) {
    rawJson = `[Serialization Error: ${e.message}]`;
  }

  return {
    objectType,
    constructorName,
    ownProperties,
    prototypeMethods: protoMethods.sort(),
    propertyValues: propValues,
    isIterable,
    size,
    rawJson,
  };
}

/**
 * Coordinate helpers: "A1" <-> (row: 0, col: 0)
 */
export function colNameToIndex(colName: string): number {
  let index = 0;
  const upper = colName.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    index = index * 26 + (upper.charCodeAt(i) - 64);
  }
  return index - 1;
}

export function indexToColName(colIndex: number): string {
  let result = '';
  let temp = colIndex + 1;
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    temp = Math.floor((temp - 1) / 26);
  }
  return result;
}

export function parseA1Coordinate(coord: string): { row: number; col: number } | null {
  const match = coord.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  const colStr = match[1];
  const rowStr = match[2];
  return {
    col: colNameToIndex(colStr),
    row: parseInt(rowStr, 10) - 1,
  };
}

export function parseA1Range(rangeStr: string): {
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
} | null {
  const cleaned = rangeStr.trim().toUpperCase();
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    if (parts.length !== 2) return null;
    const start = parseA1Coordinate(parts[0]);
    const end = parseA1Coordinate(parts[1]);
    if (!start || !end) return null;
    return {
      startRow: Math.min(start.row, end.row),
      endRow: Math.max(start.row, end.row),
      startCol: Math.min(start.col, end.col),
      endCol: Math.max(start.col, end.col),
    };
  }
  const single = parseA1Coordinate(cleaned);
  if (!single) return null;
  return {
    startRow: single.row,
    endRow: single.row,
    startCol: single.col,
    endCol: single.col,
  };
}

export function formatA1Range(startRow: number, startCol: number, endRow: number, endCol: number): string {
  const start = `${indexToColName(startCol)}${startRow + 1}`;
  if (startRow === endRow && startCol === endCol) {
    return start;
  }
  const end = `${indexToColName(endCol)}${endRow + 1}`;
  return `${start}:${end}`;
}
