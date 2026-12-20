use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, process::Command};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct LibraryData {
    books: Vec<Book>,
    sessions: Vec<ReadingSession>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Book {
    id: String,
    title: String,
    author: String,
    #[serde(default = "default_category")]
    category: String,
    #[serde(default)]
    shelf: BookShelf,
    cover_image: Option<String>,
    #[serde(default)]
    pdf_path: Option<String>,
    total_pages: u32,
    current_page: u32,
    target: ReadingTarget,
    added_at: String,
    updated_at: String,
    finished_at: Option<String>,
}

fn default_category() -> String {
    "Unsorted".to_string()
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum BookShelf {
    #[default]
    Active,
    ReadingList,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum ReadingTarget {
    PagesPerDay {
        pages: u32,
    },
    PagesEveryDays {
        pages: u32,
        days: u32,
    },
    PagesPerWeek {
        pages: u32,
    },
    Deadline {
        #[serde(rename = "finishBy", alias = "finish_by")]
        finish_by: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReadingSession {
    id: String,
    book_id: String,
    date: String,
    from_page: u32,
    to_page: u32,
    pages_read: u32,
    created_at: String,
}

fn library_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Could not resolve app data directory: {err}"))?;

    fs::create_dir_all(&dir).map_err(|err| {
        format!(
            "Could not create app data directory {}: {err}",
            dir.display()
        )
    })?;

    Ok(dir.join("library.json"))
}

#[tauri::command]
fn load_library(app: AppHandle) -> Result<LibraryData, String> {
    let path = library_path(&app)?;

    if !path.exists() {
        return Ok(LibraryData::default());
    }

    let content = fs::read_to_string(&path)
        .map_err(|err| format!("Could not read {}: {err}", path.display()))?;

    if content.trim().is_empty() {
        return Ok(LibraryData::default());
    }

    serde_json::from_str(&content)
        .map_err(|err| format!("Could not parse {}: {err}", path.display()))
}

#[tauri::command]
fn save_library(app: AppHandle, data: LibraryData) -> Result<(), String> {
    let path = library_path(&app)?;
    let temp_path = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(&data)
        .map_err(|err| format!("Could not serialize library data: {err}"))?;

    fs::write(&temp_path, json)
        .map_err(|err| format!("Could not write {}: {err}", temp_path.display()))?;
    fs::rename(&temp_path, &path).map_err(|err| {
        format!(
            "Could not replace {} with {}: {err}",
            path.display(),
            temp_path.display()
        )
    })?;

    Ok(())
}

#[tauri::command]
fn open_pdf(path: String) -> Result<(), String> {
    let pdf_path = PathBuf::from(path);

    if !pdf_path.exists() {
        return Err(format!("PDF not found: {}", pdf_path.display()));
    }

    if !pdf_path.is_file() {
        return Err(format!("PDF is not a file: {}", pdf_path.display()));
    }

    let pdf_path = pdf_path
        .canonicalize()
        .map_err(|err| format!("Could not resolve PDF path: {err}"))?;

    #[cfg(target_os = "macos")]
    {
        let output = Command::new("/usr/bin/open")
            .arg(&pdf_path)
            .output()
            .map_err(|err| format!("Could not open PDF: {err}"))?;
        if !output.status.success() {
            return Err(format!(
                "Could not open PDF: {}",
                String::from_utf8_lossy(&output.stderr).trim()
            ));
        }
    }

    #[cfg(target_os = "linux")]
    Command::new("okular")
        .arg(&pdf_path)
        .spawn()
        .map_err(|err| {
            format!("Could not open Okular. Install it with `sudo dnf install okular`: {err}")
        })?;
    #[cfg(target_os = "windows")]
    Command::new("explorer")
        .arg(&pdf_path)
        .spawn()
        .map_err(|err| format!("Could not open PDF: {err}"))?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            load_library,
            save_library,
            open_pdf
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::ReadingTarget;
    use serde_json::{from_value, json, to_value};

    #[test]
    fn deadline_round_trips_with_the_frontend_field_name() {
        let target = json!({"kind": "deadline", "finishBy": "2027-01-15"});
        let deadline: ReadingTarget = from_value(target.clone()).unwrap();
        assert_eq!(to_value(deadline).unwrap(), target);

        let legacy = json!({"kind": "deadline", "finish_by": "2027-01-15"});
        let saved: ReadingTarget = from_value(legacy).unwrap();
        assert_eq!(to_value(saved).unwrap(), target);
    }
}
