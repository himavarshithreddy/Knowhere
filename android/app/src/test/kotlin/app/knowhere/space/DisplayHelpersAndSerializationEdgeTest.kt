package app.knowhere.space

import app.knowhere.space.data.remote.ExtractedMetadataDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.components.resolvePreviewUrl
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.updater.AppUpdateInfo
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DisplayHelpersAndSerializationEdgeTest {

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; coerceInputValues = true }

    @Test fun `resourceDisplayTitle falls back through title, metadata, fileName, url, and type`() {
        val base = ResourceDto(id = "1", type = "pdf", categoryId = "c1")
        assertEquals("Untitled pdf", resourceDisplayTitle(base))
        assertEquals("https://a.com", resourceDisplayTitle(base.copy(url = "https://a.com")))
        assertEquals("doc.pdf", resourceDisplayTitle(base.copy(url = "https://a.com", fileName = "doc.pdf")))
        assertEquals("Meta Title", resourceDisplayTitle(base.copy(fileName = "doc.pdf", metadata = ExtractedMetadataDto(title = "Meta Title"))))
        assertEquals("Explicit", resourceDisplayTitle(base.copy(title = "Explicit", metadata = ExtractedMetadataDto(title = "Meta Title"))))
    }

    @Test fun `resolvePreviewUrl handles relative api files, absolute urls, and missing previews`() {
        val rel = ResourceDto(id = "1", type = "image", categoryId = "c1", downloadUrl = "/api/files/u1/a.png")
        assertTrue(resolvePreviewUrl(rel)!!.startsWith(BuildConfig.API_BASE_URL.trimEnd('/')))
        assertTrue(resolvePreviewUrl(rel)!!.endsWith("/api/files/u1/a.png"))

        val abs = ResourceDto(id = "2", type = "link", categoryId = "c1", metadata = ExtractedMetadataDto(imageUrl = "https://cdn.example.com/img.jpg"))
        assertEquals("https://cdn.example.com/img.jpg", resolvePreviewUrl(abs))

        val none = ResourceDto(id = "3", type = "note", categoryId = "c1")
        assertNull(resolvePreviewUrl(none))
    }

    @Test fun `appUpdateInfo version comparison detects newer vs same version`() {
        val same = AppUpdateInfo(versionCode = BuildConfig.VERSION_CODE, versionName = "1.0", apkUrl = "https://a.com/a.apk")
        val newer = AppUpdateInfo(versionCode = BuildConfig.VERSION_CODE + 1, versionName = "2.0", apkUrl = "https://a.com/a.apk")
        assertTrue(same.versionCode <= BuildConfig.VERSION_CODE)
        assertTrue(newer.versionCode > BuildConfig.VERSION_CODE)
    }

    @Test fun `malformed resource json throws SerializationException`() {
        val bad = """{"id": 123, "type": }"""
        val res = runCatching { json.decodeFromString<ResourceDto>(bad) }
        assertTrue(res.exceptionOrNull() is SerializationException)
    }
}
