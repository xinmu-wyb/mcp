export default () => ({
  port: parseInt(process.env.PORT, 10) || 3000,
  mcp: {
    name: process.env.MCP_NAME || 'resume-filter-server',
    version: process.env.MCP_VERSION || '1.0.0',
  },
  email: {
    imap: {
      host: process.env.IMAP_HOST || 'imap.163.com',
      port: parseInt(process.env.IMAP_PORT, 10) || 993,
      secure: process.env.IMAP_SECURE === 'true',
      authTimeout: parseInt(process.env.IMAP_AUTH_TIMEOUT, 10) || 30000, // 30秒
      connTimeout: parseInt(process.env.IMAP_CONN_TIMEOUT, 10) || 30000, // 30秒
      auth: {
        user: process.env.IMAP_USER,
        pass: process.env.IMAP_PASS,
      },
    },
    mailbox: process.env.IMAP_MAILBOX || 'INBOX',
  },
  resume: {
    supportedFormats: ['pdf', 'doc', 'docx'],
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 10 * 1024 * 1024, // 10MB
    storagePath: process.env.RESUME_STORAGE_PATH || './storage/resumes',
  },
  search: {
    defaultLimit: parseInt(process.env.SEARCH_DEFAULT_LIMIT, 10) || 50,
    maxLimit: parseInt(process.env.SEARCH_MAX_LIMIT, 10) || 200,
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: {
      enabled: process.env.LOG_FILE_ENABLED === 'true',
      path: process.env.LOG_FILE_PATH || './logs',
      maxSize: process.env.LOG_FILE_MAX_SIZE || '10m',
      maxFiles: parseInt(process.env.LOG_FILE_MAX_FILES, 10) || 5,
    },
  },
});
