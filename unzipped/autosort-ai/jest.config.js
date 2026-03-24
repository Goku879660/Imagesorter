/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  modulePaths: ['<rootDir>'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: {
        module: 'commonjs',
        esModuleInterop: true,
        paths: {},
      }
    }]
  },
  collectCoverageFrom: [
    'server/src/services/**/*.ts',
    '!server/src/**/*.d.ts'
  ],
};
