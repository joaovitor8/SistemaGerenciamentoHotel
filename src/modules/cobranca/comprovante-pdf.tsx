// O que é: o layout do comprovante em PDF.
// Onde é usado: cobranca/comprovantes.ts.

import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ConteudoComprovante } from "./conteudo-comprovante";

const estilos = StyleSheet.create({
  pagina: { padding: 36, fontSize: 10, fontFamily: "Helvetica", color: "#1c2a29" },
  titulo: { fontSize: 15, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  suave: { color: "#55635f" },
  bloco: { marginTop: 14 },
  subtitulo: { fontFamily: "Helvetica-Bold", marginBottom: 4 },
  linha: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2, fontFamily: "Helvetica-Bold" },
  rodape: { marginTop: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  qr: { width: 90, height: 90 },
  aviso: { fontFamily: "Helvetica-Bold" },
});

// Uma lista de linhas com descrição e valor.
function Linhas({ titulo, linhas }: { titulo: string; linhas: { descricao: string; valor: string }[] }) {
  if (linhas.length === 0) return null;
  return (
    <View style={estilos.bloco}>
      <Text style={estilos.subtitulo}>{titulo}</Text>
      {linhas.map((l, i) => (
        <View key={i} style={estilos.linha}>
          <Text>{l.descricao}</Text>
          <Text>{l.valor}</Text>
        </View>
      ))}
    </View>
  );
}

// Gera o PDF do comprovante, com o QR Code que leva à página do hóspede.
export function renderizarComprovantePdf(c: ConteudoComprovante, qrPng: string): Promise<Buffer> {
  return renderToBuffer(
    <Document title={c.titulo}>
      <Page size="A4" style={estilos.pagina}>
        {c.hotel.map((l, i) => (
          <Text key={i} style={i === 0 ? estilos.subtitulo : estilos.suave}>
            {l}
          </Text>
        ))}
        <View style={estilos.bloco}>
          <Text style={estilos.titulo}>{c.titulo}</Text>
          <Text style={estilos.suave}>{c.emitidoEm}</Text>
        </View>
        <View style={estilos.bloco}>
          {c.hospede.map((l, i) => (
            <Text key={i}>{l}</Text>
          ))}
        </View>
        <Linhas titulo="Itens" linhas={c.itens} />
        <Linhas titulo="Pagamentos" linhas={c.pagamentos} />
        <View style={estilos.bloco}>
          {c.linhasTotais.map((t) => (
            <View key={t.rotulo} style={estilos.total}>
              <Text>{t.rotulo}</Text>
              <Text>{t.valor}</Text>
            </View>
          ))}
        </View>
        <View style={estilos.rodape}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf não aceita alt */}
          <Image src={qrPng} style={estilos.qr} />
          <View>
            <Text style={estilos.aviso}>{c.aviso}</Text>
            <Text style={estilos.suave}>Aponte a câmera para ver a sua reserva.</Text>
          </View>
        </View>
      </Page>
    </Document>,
  );
}
