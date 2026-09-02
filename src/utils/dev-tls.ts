import selfsigned from "selfsigned";
import { ListLanAddresses } from "./network";

export type DevTlsCredentials = {
  key: string;
  cert: string;
};

/** Generates a self-signed TLS certificate for local/LAN dev HTTPS. */
export async function CreateDevTlsCredentials(): Promise<DevTlsCredentials> {
  const altNames: Array<{ type: 2 | 7; value?: string; ip?: string }> = [
    { type: 2, value: "localhost" },
    { type: 7, ip: "127.0.0.1" },
  ];
  for (const item of ListLanAddresses()) {
    altNames.push({ type: 7, ip: item.address });
  }

  const notBeforeDate = new Date();
  const notAfterDate = new Date(notBeforeDate);
  notAfterDate.setDate(notAfterDate.getDate() + 825);

  const pems = await selfsigned.generate([{ name: "commonName", value: "Damoon Customer Club Dev" }], {
    notBeforeDate,
    notAfterDate,
    keySize: 2048,
    algorithm: "sha256",
    extensions: [
      {
        name: "subjectAltName",
        altNames,
      },
    ],
  });

  return {
    key: pems.private,
    cert: pems.cert,
  };
}

/** Maps the devHttps flag to the URL scheme used in logs and redirects. */
export function DevUrlScheme(devHttps: boolean): "http" | "https" {
  return devHttps ? "https" : "http";
}
