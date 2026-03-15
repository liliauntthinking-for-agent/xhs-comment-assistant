#!/usr/bin/env python3
"""使用阿里云百炼 Wan2.6-Image 模型生成图标"""

import os
import requests
import sys

def generate_icon(prompt, size="1024x1024", output_file="icon.png"):
    """生成图标并保存"""
    
    api_key = os.getenv("DASHSCOPE_API_KEY")
    if not api_key:
        print("错误：未设置 DASHSCOPE_API_KEY 环境变量")
        sys.exit(1)
    
    # Wan2.6-Image API 调用
    url = "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation"
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    # 解析尺寸
    width, height = size.split("x")
    
    payload = {
        "model": "qwen-image-plus",
        "input": {
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"text": prompt}
                    ]
                }
            ]
        },
        "parameters": {
            "size": f"{width}*{height}",
            "prompt_extend": True,
            "watermark": False
        }
    }
    
    print(f"正在生成图标: {size}...")
    
    try:
        response = requests.post(url, headers=headers, json=payload)
        result = response.json()
        
        if response.status_code != 200:
            print(f"API 错误: {result}")
            sys.exit(1)
        
        # 获取图片 URL
        image_url = result["output"]["choices"][0]["message"]["content"][0]["image"]
        
        # 下载图片
        img_response = requests.get(image_url)
        if img_response.status_code == 200:
            with open(output_file, "wb") as f:
                f.write(img_response.content)
            print(f"✓ 已保存: {output_file}")
            return output_file
        else:
            print(f"下载图片失败: {img_response.status_code}")
            sys.exit(1)
            
    except Exception as e:
        print(f"错误: {e}")
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("用法: python generate_icon.py 'prompt' [size] [output_file]")
        print("示例: python generate_icon.py '一只可爱的猫' 1024x1024 icon.png")
        sys.exit(1)
    
    prompt = sys.argv[1]
    size = sys.argv[2] if len(sys.argv) > 2 else "1024x1024"
    output = sys.argv[3] if len(sys.argv) > 3 else "icon.png"
    
    generate_icon(prompt, size, output)
