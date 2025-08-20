/**
 * Integration test runner
 * Orchestrates running all integration tests and provides summary reporting
 */

import { execSync } from 'child_process';
import * as path from 'path';

interface TestResult {
  testFile: string;
  passed: boolean;
  duration: number;
  error?: string;
}

class IntegrationTestRunner {
  private results: TestResult[] = [];

  async runAllTests(): Promise<void> {
    console.log('🚀 Starting Integration Test Suite...\n');

    const testFiles = [
      'glucose-monitoring.integration.test.ts',
      'treatment-entry-sync.integration.test.ts',
      'offline-online-transitions.integration.test.ts'
    ];

    for (const testFile of testFiles) {
      await this.runSingleTest(testFile);
    }

    this.printSummary();
  }

  private async runSingleTest(testFile: string): Promise<void> {
    console.log(`📋 Running ${testFile}...`);
    const startTime = Date.now();

    try {
      const testPath = path.join(__dirname, testFile);
      execSync(`npx jest ${testPath} --verbose`, {
        stdio: 'inherit',
        cwd: process.cwd()
      });

      const duration = Date.now() - startTime;
      this.results.push({
        testFile,
        passed: true,
        duration
      });

      console.log(`✅ ${testFile} passed (${duration}ms)\n`);
    } catch (error) {
      const duration = Date.now() - startTime;
      this.results.push({
        testFile,
        passed: false,
        duration,
        error: error instanceof Error ? error.message : String(error)
      });

      console.log(`❌ ${testFile} failed (${duration}ms)\n`);
    }
  }

  private printSummary(): void {
    console.log('\n📊 Integration Test Summary');
    console.log('=' .repeat(50));

    const passed = this.results.filter(r => r.passed).length;
    const failed = this.results.filter(r => !r.passed).length;
    const totalDuration = this.results.reduce((sum, r) => sum + r.duration, 0);

    console.log(`Total Tests: ${this.results.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Total Duration: ${totalDuration}ms`);

    if (failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.results
        .filter(r => !r.passed)
        .forEach(r => {
          console.log(`  - ${r.testFile}: ${r.error}`);
        });
    }

    console.log('\n✨ Integration test run complete!');
    
    if (failed > 0) {
      process.exit(1);
    }
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  const runner = new IntegrationTestRunner();
  runner.runAllTests().catch(error => {
    console.error('Integration test runner failed:', error);
    process.exit(1);
  });
}

export { IntegrationTestRunner };