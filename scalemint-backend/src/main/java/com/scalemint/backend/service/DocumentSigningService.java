package com.scalemint.backend.service;

import com.scalemint.backend.dto.SignaturePlacementRequest;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.List;

// Burns a client-generated signature image (name rendered in a cursive font + a date line,
// produced on the frontend) into a copy of the uploaded contract at the dropped position.
// The original upload is left untouched - this writes a separate signed copy.
@Service
public class DocumentSigningService {

    public byte[] burnIntoPdf(byte[] original, List<SignaturePlacementRequest> placements) {
        try (PDDocument document = Loader.loadPDF(original)) {
            for (SignaturePlacementRequest placement : placements) {
                PDPage page = document.getPage(placement.getPageNumber());
                PDRectangle box = page.getMediaBox();
                PDImageXObject pdImage = PDImageXObject.createFromByteArray(
                        document, decodeBase64Image(placement.getSignatureImageBase64()), "signature");

                float widthPt = (float) (placement.getWidthPercent() * box.getWidth());
                float heightPt = widthPt * ((float) pdImage.getHeight() / pdImage.getWidth());
                float xPt = (float) (placement.getXPercent() * box.getWidth());
                float yFromTopPt = (float) (placement.getYPercent() * box.getHeight());
                // PDF coordinates are bottom-left origin, but the placement was captured top-down in the browser.
                float yPt = box.getHeight() - yFromTopPt - heightPt;

                // Prepended (not appended) so our draw call runs before the page's own content -
                // at that point the CTM is still the page default, so xPt/yPt map directly to page
                // coordinates. Appending after the original content would inherit whatever
                // transform it left active (common in browser-exported PDFs), skewing placement.
                try (PDPageContentStream stream = new PDPageContentStream(
                        document, page, PDPageContentStream.AppendMode.PREPEND, true)) {
                    stream.saveGraphicsState();
                    stream.drawImage(pdImage, xPt, yPt, widthPt, heightPt);
                    stream.restoreGraphicsState();
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.save(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to burn signature into PDF", e);
        }
    }

    public byte[] burnIntoImage(byte[] original, String formatName, List<SignaturePlacementRequest> placements) {
        try {
            BufferedImage base = ImageIO.read(new ByteArrayInputStream(original));
            Graphics2D g = base.createGraphics();
            for (SignaturePlacementRequest placement : placements) {
                BufferedImage stamp = ImageIO.read(new ByteArrayInputStream(decodeBase64Image(placement.getSignatureImageBase64())));
                int width = (int) (placement.getWidthPercent() * base.getWidth());
                int height = (int) (width * ((double) stamp.getHeight() / stamp.getWidth()));
                int x = (int) (placement.getXPercent() * base.getWidth());
                int y = (int) (placement.getYPercent() * base.getHeight());
                g.drawImage(stamp, x, y, width, height, null);
            }
            g.dispose();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(base, formatName, out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to burn signature into image", e);
        }
    }

    private byte[] decodeBase64Image(String base64) {
        String data = base64.contains(",") ? base64.substring(base64.indexOf(',') + 1) : base64;
        return Base64.getDecoder().decode(data);
    }
}
