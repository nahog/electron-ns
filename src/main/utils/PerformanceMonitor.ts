/**
 * Performance monitoring utility for runtime performance tracking
 * Provides memory usage monitoring, execution time tracking, and performance optimization
 */

export interface PerformanceMetrics {
  timestamp: number;
  executionTime?: number;
  memoryUsage: NodeJS.MemoryUsage;
  cpuUsage?: NodeJS.CpuUsage;
  operationName: string;
  metadata?: Record<string, any>;
}

export interface PerformanceThresholds {
  maxExecutionTime: number; // milliseconds
  maxMemoryUsage: number; // bytes
  maxCpuUsage: number; // percentage
}

export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private metrics: PerformanceMetrics[] = [];
  private maxMetricsHistory = 1000;
  private thresholds: PerformanceThresholds = {
    maxExecutionTime: 5000, // 5 seconds
    maxMemoryUsage: 500 * 1024 * 1024, // 500MB
    maxCpuUsage: 80 // 80%
  };

  private constructor() {}

  public static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  /**
   * Start monitoring an operation
   */
  public startOperation(operationName: string): PerformanceTracker {
    return new PerformanceTracker(operationName, this);
  }

  /**
   * Record performance metrics
   */
  public recordMetrics(metrics: PerformanceMetrics): void {
    this.metrics.push(metrics);
    
    // Keep only recent metrics to prevent memory leaks
    if (this.metrics.length > this.maxMetricsHistory) {
      this.metrics = this.metrics.slice(-this.maxMetricsHistory);
    }

    // Check for performance issues
    this.checkThresholds(metrics);
  }

  /**
   * Get recent performance metrics
   */
  public getMetrics(limit?: number): PerformanceMetrics[] {
    const metricsToReturn = limit ? this.metrics.slice(-limit) : this.metrics;
    return [...metricsToReturn]; // Return copy to prevent external modification
  }

  /**
   * Get performance summary for a specific operation
   */
  public getOperationSummary(operationName: string): {
    count: number;
    averageExecutionTime: number;
    maxExecutionTime: number;
    minExecutionTime: number;
    averageMemoryUsage: number;
    maxMemoryUsage: number;
  } {
    const operationMetrics = this.metrics.filter(m => m.operationName === operationName);
    
    if (operationMetrics.length === 0) {
      return {
        count: 0,
        averageExecutionTime: 0,
        maxExecutionTime: 0,
        minExecutionTime: 0,
        averageMemoryUsage: 0,
        maxMemoryUsage: 0
      };
    }

    const executionTimes = operationMetrics
      .filter(m => m.executionTime !== undefined)
      .map(m => m.executionTime!);
    
    const memoryUsages = operationMetrics.map(m => m.memoryUsage.heapUsed);

    return {
      count: operationMetrics.length,
      averageExecutionTime: executionTimes.reduce((a, b) => a + b, 0) / executionTimes.length || 0,
      maxExecutionTime: Math.max(...executionTimes) || 0,
      minExecutionTime: Math.min(...executionTimes) || 0,
      averageMemoryUsage: memoryUsages.reduce((a, b) => a + b, 0) / memoryUsages.length,
      maxMemoryUsage: Math.max(...memoryUsages)
    };
  }

  /**
   * Get current system performance
   */
  public getCurrentSystemMetrics(): {
    memory: NodeJS.MemoryUsage;
    cpu: NodeJS.CpuUsage;
    uptime: number;
  } {
    return {
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      uptime: process.uptime()
    };
  }

  /**
   * Check if current metrics exceed thresholds
   */
  private checkThresholds(metrics: PerformanceMetrics): void {
    const warnings: string[] = [];

    if (metrics.executionTime && metrics.executionTime > this.thresholds.maxExecutionTime) {
      warnings.push(`Execution time (${metrics.executionTime}ms) exceeds threshold (${this.thresholds.maxExecutionTime}ms)`);
    }

    if (metrics.memoryUsage.heapUsed > this.thresholds.maxMemoryUsage) {
      warnings.push(`Memory usage (${Math.round(metrics.memoryUsage.heapUsed / 1024 / 1024)}MB) exceeds threshold (${Math.round(this.thresholds.maxMemoryUsage / 1024 / 1024)}MB)`);
    }

    if (warnings.length > 0) {
      console.warn(`Performance warning for ${metrics.operationName}:`, warnings.join(', '));
    }
  }

  /**
   * Update performance thresholds
   */
  public setThresholds(thresholds: Partial<PerformanceThresholds>): void {
    this.thresholds = { ...this.thresholds, ...thresholds };
  }

  /**
   * Clear metrics history
   */
  public clearMetrics(): void {
    this.metrics = [];
  }

  /**
   * Generate performance report
   */
  public generateReport(): {
    summary: {
      totalOperations: number;
      uniqueOperations: number;
      timeRange: { start: number; end: number };
      averageMemoryUsage: number;
      peakMemoryUsage: number;
    };
    operationSummaries: Record<string, any>;
    recentMetrics: PerformanceMetrics[];
  } {
    const uniqueOperations = [...new Set(this.metrics.map(m => m.operationName))];
    const memoryUsages = this.metrics.map(m => m.memoryUsage.heapUsed);
    
    const operationSummaries: Record<string, any> = {};
    uniqueOperations.forEach(op => {
      operationSummaries[op] = this.getOperationSummary(op);
    });

    return {
      summary: {
        totalOperations: this.metrics.length,
        uniqueOperations: uniqueOperations.length,
        timeRange: {
          start: this.metrics.length > 0 ? this.metrics[0].timestamp : 0,
          end: this.metrics.length > 0 ? this.metrics[this.metrics.length - 1].timestamp : 0
        },
        averageMemoryUsage: memoryUsages.reduce((a, b) => a + b, 0) / memoryUsages.length || 0,
        peakMemoryUsage: Math.max(...memoryUsages) || 0
      },
      operationSummaries,
      recentMetrics: this.getMetrics(10)
    };
  }
}

/**
 * Performance tracker for individual operations
 */
export class PerformanceTracker {
  private startTime: number;
  private startMemory: NodeJS.MemoryUsage;
  private startCpu: NodeJS.CpuUsage;
  private operationName: string;
  private monitor: PerformanceMonitor;
  private metadata: Record<string, any> = {};

  constructor(operationName: string, monitor: PerformanceMonitor) {
    this.operationName = operationName;
    this.monitor = monitor;
    this.startTime = performance.now();
    this.startMemory = process.memoryUsage();
    this.startCpu = process.cpuUsage();
  }

  /**
   * Add metadata to the performance tracking
   */
  public addMetadata(key: string, value: any): void {
    this.metadata[key] = value;
  }

  /**
   * End the performance tracking and record metrics
   */
  public end(): PerformanceMetrics {
    const endTime = performance.now();
    const endMemory = process.memoryUsage();
    const endCpu = process.cpuUsage(this.startCpu);

    const metrics: PerformanceMetrics = {
      timestamp: Date.now(),
      executionTime: endTime - this.startTime,
      memoryUsage: endMemory,
      cpuUsage: endCpu,
      operationName: this.operationName,
      metadata: { ...this.metadata }
    };

    this.monitor.recordMetrics(metrics);
    return metrics;
  }
}

/**
 * Decorator for automatic performance monitoring
 */
export function MonitorPerformance(operationName?: string) {
  return function (target: any, propertyName: string, descriptor: PropertyDescriptor) {
    const method = descriptor.value;
    const finalOperationName = operationName || `${target.constructor.name}.${propertyName}`;

    descriptor.value = async function (...args: any[]) {
      const monitor = PerformanceMonitor.getInstance();
      const tracker = monitor.startOperation(finalOperationName);
      
      try {
        const result = await method.apply(this, args);
        tracker.addMetadata('success', true);
        tracker.addMetadata('argsCount', args.length);
        return result;
      } catch (error) {
        tracker.addMetadata('success', false);
        tracker.addMetadata('error', error instanceof Error ? error.message : 'Unknown error');
        throw error;
      } finally {
        tracker.end();
      }
    };

    return descriptor;
  };
}

/**
 * Utility function for measuring async operations
 */
export async function measureAsync<T>(
  operationName: string,
  operation: () => Promise<T>,
  metadata?: Record<string, any>
): Promise<{ result: T; metrics: PerformanceMetrics }> {
  const monitor = PerformanceMonitor.getInstance();
  const tracker = monitor.startOperation(operationName);
  
  if (metadata) {
    Object.entries(metadata).forEach(([key, value]) => {
      tracker.addMetadata(key, value);
    });
  }

  try {
    const result = await operation();
    tracker.addMetadata('success', true);
    const metrics = tracker.end();
    return { result, metrics };
  } catch (error) {
    tracker.addMetadata('success', false);
    tracker.addMetadata('error', error instanceof Error ? error.message : 'Unknown error');
    const metrics = tracker.end();
    throw error;
  }
}

/**
 * Utility function for measuring sync operations
 */
export function measure<T>(
  operationName: string,
  operation: () => T,
  metadata?: Record<string, any>
): { result: T; metrics: PerformanceMetrics } {
  const monitor = PerformanceMonitor.getInstance();
  const tracker = monitor.startOperation(operationName);
  
  if (metadata) {
    Object.entries(metadata).forEach(([key, value]) => {
      tracker.addMetadata(key, value);
    });
  }

  try {
    const result = operation();
    tracker.addMetadata('success', true);
    const metrics = tracker.end();
    return { result, metrics };
  } catch (error) {
    tracker.addMetadata('success', false);
    tracker.addMetadata('error', error instanceof Error ? error.message : 'Unknown error');
    const metrics = tracker.end();
    throw error;
  }
}

export default PerformanceMonitor;