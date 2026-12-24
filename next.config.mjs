// unzipper (dipakai exceljs) menyebut SDK AWS untuk fitur S3 yang tidak dipakai. Tanpa ini build gagal.
export default { webpack: config => { config.resolve.alias['@aws-sdk/client-s3'] = false; return config } }
