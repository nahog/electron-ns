export class DatabaseError extends Error {
  constructor(message: string, public readonly originalError?: Error) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export class DatabaseConnectionError extends DatabaseError {
  constructor(message: string, originalError?: Error) {
    super(message, originalError);
    this.name = 'DatabaseConnectionError';
  }
}

export class DatabaseSchemaError extends DatabaseError {
  constructor(message: string, originalError?: Error) {
    super(message, originalError);
    this.name = 'DatabaseSchemaError';
  }
}

export class DatabaseQueryError extends DatabaseError {
  constructor(message: string, originalError?: Error) {
    super(message, originalError);
    this.name = 'DatabaseQueryError';
  }
}

export function handleDatabaseError(error: any, operation: string): DatabaseError {
  if (error instanceof DatabaseError) {
    return error;
  }

  const message = `Database operation '${operation}' failed: ${error.message || error}`;
  
  if (error.code === 'SQLITE_CANTOPEN') {
    return new DatabaseConnectionError(message, error);
  }
  
  if (error.code === 'SQLITE_SCHEMA') {
    return new DatabaseSchemaError(message, error);
  }
  
  return new DatabaseQueryError(message, error);
}